/**
 * validation.js — Pure business rules, request form validation, overdue/fine math,
 * and state-transition guards so invalid actions are blocked regardless of UI state.
 */
(function (global) {
  'use strict';

  const FINE_PER_DAY = 10;
  const MAX_ACTIVE_REQUESTS = 3;
  const MAX_UNITS_PER_REQUEST = 2;
  const MAX_LOAN_DAYS = 7;

  function normalizeRollNo(rollNo) {
    return String(rollNo || '').trim().toUpperCase();
  }

  function isActiveStatus(status) {
    return status === 'Pending' || status === 'Approved';
  }

  /**
   * Overdue is a computed display state: an Approved request where today > returnDate.
   */
  function isOverdue(request, today) {
    if (!request || request.status !== 'Approved') {
      return false;
    }
    const lateDays = global.LabKitStorage.diffDays(request.returnDate, today);
    return lateDays !== null && lateDays > 0;
  }

  /**
   * Computes Rs. 10 per whole day late between returnDate and endDate.
   */
  function computeFine(returnDate, endDate) {
    const lateDays = global.LabKitStorage.diffDays(returnDate, endDate);
    if (lateDays === null || lateDays <= 0) {
      return 0;
    }
    return lateDays * FINE_PER_DAY;
  }

  /**
   * Returns the fine to display:
   * - Returned: permanently uses stored finalFine (never recalculated).
   * - Approved & overdue: live calculation against today.
   * - Otherwise: 0.
   */
  function getDisplayFine(request, today) {
    if (!request) return 0;
    if (request.status === 'Returned') {
      return typeof request.finalFine === 'number' ? request.finalFine : 0;
    }
    if (isOverdue(request, today)) {
      return computeFine(request.returnDate, today);
    }
    return 0;
  }

  function getOverdueDays(request, today) {
    if (!request) return 0;
    if (request.status === 'Returned' && request.returnedOn) {
      const d = global.LabKitStorage.diffDays(request.returnDate, request.returnedOn);
      return d && d > 0 ? d : 0;
    }
    if (isOverdue(request, today)) {
      const d = global.LabKitStorage.diffDays(request.returnDate, today);
      return d && d > 0 ? d : 0;
    }
    return 0;
  }

  /**
   * Validates all 8 rules for creating a new borrow request.
   * Returns { valid, errors: { studentName, rollNo, itemId, quantity, borrowDate, returnDate, general }, normalized }.
   */
  function validateBorrowRequest(input, state) {
    const Storage = global.LabKitStorage;
    const today = Storage.getToday(state.settings);
    const errors = {};

    const studentName = String(input.studentName || '').trim();
    const rollNo = normalizeRollNo(input.rollNo);
    const itemId = String(input.itemId || '').trim();
    const qtyRaw = String(input.quantity === undefined || input.quantity === null ? '' : input.quantity).trim();
    const borrowDate = String(input.borrowDate || '').trim();
    const returnDate = String(input.returnDate || '').trim();

    // 1. Name: required, trimmed, letters and spaces only, min 2 characters
    if (!studentName) {
      errors.studentName = 'Student name is required.';
    } else if (studentName.length < 2) {
      errors.studentName = 'Student name must be at least 2 characters.';
    } else if (!/^[A-Za-z ]+$/.test(studentName)) {
      errors.studentName = 'Student name must contain letters and spaces only.';
    }

    // 2. Roll number: required, trimmed, alphanumeric + - and /, 3-15 chars, uppercase normalized
    let rollValid = false;
    if (!rollNo) {
      errors.rollNo = 'Roll number is required.';
    } else if (rollNo.length < 3 || rollNo.length > 15) {
      errors.rollNo = 'Roll number must be 3 to 15 characters.';
    } else if (!/^[A-Z0-9\-\/]+$/.test(rollNo)) {
      errors.rollNo = 'Roll number may only contain letters, numbers, - and /.';
    } else {
      rollValid = true;
    }

    // 3. Item: must be selected, must exist, and must not be Out of Stock
    let selectedItem = null;
    if (!itemId) {
      errors.itemId = 'Please select an equipment item.';
    } else {
      selectedItem = state.items.find(function (it) {
        return it.id === itemId;
      }) || null;

      if (!selectedItem) {
        errors.itemId = 'Selected item does not exist.';
      } else if (selectedItem.availableUnits <= 0) {
        errors.itemId = selectedItem.name + ' is currently Out of Stock.';
      }
    }

    // 4. Quantity: whole number, min 1, max 2, and <= availableUnits
    let parsedQty = null;
    if (!qtyRaw) {
      errors.quantity = 'Quantity is required.';
    } else if (!/^-?\d+$/.test(qtyRaw)) {
      errors.quantity = 'Quantity must be a whole number.';
    } else {
      parsedQty = Number(qtyRaw);
      if (parsedQty < 1) {
        errors.quantity = 'Quantity must be at least 1.';
      } else if (parsedQty > MAX_UNITS_PER_REQUEST) {
        errors.quantity = 'Maximum ' + MAX_UNITS_PER_REQUEST + ' units allowed per request.';
      } else if (selectedItem && selectedItem.availableUnits > 0 && parsedQty > selectedItem.availableUnits) {
        errors.quantity =
          'Only ' + selectedItem.availableUnits + ' unit(s) available for ' + selectedItem.name + '.';
      }
    }

    // 5. Borrow date: required, valid date, cannot be before today
    const borrowValid = Storage.isValidDateString(borrowDate);
    if (!borrowDate) {
      errors.borrowDate = 'Borrow date is required.';
    } else if (!borrowValid) {
      errors.borrowDate = 'Please enter a valid borrow date.';
    } else if (Storage.diffDays(today, borrowDate) < 0) {
      errors.borrowDate = 'Borrow date cannot be before today (' + today + ').';
    }

    // 6. Return date: required, valid date, 0 to 7 days after borrow date
    const returnValid = Storage.isValidDateString(returnDate);
    if (!returnDate) {
      errors.returnDate = 'Return date is required.';
    } else if (!returnValid) {
      errors.returnDate = 'Please enter a valid return date.';
    } else if (borrowValid) {
      const spanDays = Storage.diffDays(borrowDate, returnDate);
      if (spanDays < 0) {
        errors.returnDate = 'Return date cannot be before the borrow date.';
      } else if (spanDays > MAX_LOAN_DAYS) {
        errors.returnDate = 'Return date cannot be more than ' + MAX_LOAN_DAYS + ' days after borrow date.';
      }
    }

    // 7 & 8. Student active request limits (Pending or Approved)
    if (rollValid) {
      const activeForStudent = state.requests.filter(function (req) {
        return req.rollNo === rollNo && isActiveStatus(req.status);
      });

      if (activeForStudent.length >= MAX_ACTIVE_REQUESTS) {
        errors.general =
          'Student ' +
          rollNo +
          ' already has ' +
          activeForStudent.length +
          ' active requests (max ' +
          MAX_ACTIVE_REQUESTS +
          ' Pending/Approved allowed).';
      }

      if (selectedItem) {
        const duplicateItem = activeForStudent.some(function (req) {
          return req.itemId === selectedItem.id;
        });
        if (duplicateItem && !errors.itemId) {
          errors.itemId =
            'Student ' + rollNo + ' already has an active request for ' + selectedItem.name + '.';
        }
      }
    }

    const valid = Object.keys(errors).length === 0;
    return {
      valid: valid,
      errors: errors,
      normalized: {
        studentName: studentName,
        rollNo: rollNo,
        itemId: itemId,
        quantity: parsedQty,
        borrowDate: borrowDate,
        returnDate: returnDate
      }
    };
  }

  /**
   * State-transition guards (enforce rules in business logic even if UI is bypassed).
   */
  function validateCancel(request) {
    if (!request) {
      return { ok: false, error: 'Request not found.' };
    }
    if (request.status !== 'Pending') {
      return {
        ok: false,
        error: 'Cannot cancel ' + request.id + ': only Pending requests can be cancelled (current status: ' + request.status + ').'
      };
    }
    return { ok: true };
  }

  function validateApprove(request, item) {
    if (!request) {
      return { ok: false, error: 'Request not found.' };
    }
    if (request.status !== 'Pending') {
      return {
        ok: false,
        error: 'Cannot approve ' + request.id + ': request is already ' + request.status + '.'
      };
    }
    if (!item) {
      return { ok: false, error: 'Equipment item not found for request ' + request.id + '.' };
    }
    if (item.availableUnits < request.quantity) {
      return {
        ok: false,
        error:
          'Cannot approve ' +
          request.id +
          ': requested ' +
          request.quantity +
          ' unit(s) of ' +
          item.name +
          ', but only ' +
          item.availableUnits +
          ' available.'
      };
    }
    return { ok: true };
  }

  function validateReject(request) {
    if (!request) {
      return { ok: false, error: 'Request not found.' };
    }
    if (request.status !== 'Pending') {
      return {
        ok: false,
        error: 'Cannot reject ' + request.id + ': request is already ' + request.status + '.'
      };
    }
    return { ok: true };
  }

  function validateMarkReturned(request, item) {
    if (!request) {
      return { ok: false, error: 'Request not found.' };
    }
    if (request.status !== 'Approved') {
      return {
        ok: false,
        error: 'Cannot mark ' + request.id + ' as returned: request is ' + request.status + '.'
      };
    }
    if (!item) {
      return { ok: false, error: 'Equipment item not found for request ' + request.id + '.' };
    }
    return { ok: true };
  }

  global.LabKitValidation = {
    FINE_PER_DAY: FINE_PER_DAY,
    normalizeRollNo: normalizeRollNo,
    isActiveStatus: isActiveStatus,
    isOverdue: isOverdue,
    computeFine: computeFine,
    getDisplayFine: getDisplayFine,
    getOverdueDays: getOverdueDays,
    validateBorrowRequest: validateBorrowRequest,
    validateCancel: validateCancel,
    validateApprove: validateApprove,
    validateReject: validateReject,
    validateMarkReturned: validateMarkReturned
  };
})(window);
