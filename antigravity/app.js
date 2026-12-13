/**
 * app.js — Main application controller: state lifecycle, view switching,
 * event delegation, and guarded actions for students and staff.
 */
(function (global) {
  'use strict';

  const Storage = global.LabKitStorage;
  const Validation = global.LabKitValidation;
  const UI = global.LabKitUI;

  let state = Storage.loadState();
  let currentView = 'equipment';

  const equipmentFilters = {
    search: '',
    category: 'all',
    availableOnly: false
  };

  const deskFilters = {
    search: '',
    status: 'All'
  };

  function renderAll(preferredItemId) {
    UI.renderHeader(state);
    UI.renderEquipmentView(state, equipmentFilters);
    UI.renderRequestFormOptions(state, preferredItemId);
    UI.renderMyRequestsView(state);
    UI.renderLabDeskView(state, deskFilters);
  }

  function switchView(viewName, options) {
    const validViews = ['equipment', 'request', 'my-requests', 'lab-desk'];
    if (validViews.indexOf(viewName) === -1) return;

    currentView = viewName;

    validViews.forEach(function (name) {
      const section = document.getElementById('view-' + name);
      if (section) {
        section.hidden = name !== viewName;
      }
    });

    document.querySelectorAll('[data-view]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-view') === viewName);
    });

    if (viewName === 'request') {
      const preselectId = options && options.preselectItemId ? options.preselectItemId : undefined;
      UI.renderRequestFormOptions(state, preselectId);
      document.getElementById('request-success-banner').hidden = true;
      if (preselectId) {
        UI.clearRequestErrors();
      }
    } else if (viewName === 'my-requests') {
      UI.renderMyRequestsView(state);
    } else if (viewName === 'lab-desk') {
      UI.renderLabDeskView(state, deskFilters);
    } else if (viewName === 'equipment') {
      UI.renderEquipmentView(state, equipmentFilters);
    }
  }

  function handleBorrowSubmit(event) {
    event.preventDefault();

    const successBanner = document.getElementById('request-success-banner');
    successBanner.hidden = true;
    successBanner.textContent = '';

    const rawInput = {
      studentName: document.getElementById('req-name').value,
      rollNo: document.getElementById('req-roll').value,
      itemId: document.getElementById('req-item').value,
      quantity: document.getElementById('req-qty').value,
      borrowDate: document.getElementById('req-borrow-date').value,
      returnDate: document.getElementById('req-return-date').value
    };

    const result = Validation.validateBorrowRequest(rawInput, state);
    if (!result.valid) {
      UI.showRequestErrors(result.errors);
      const firstError =
        result.errors.general ||
        result.errors.studentName ||
        result.errors.rollNo ||
        result.errors.itemId ||
        result.errors.quantity ||
        result.errors.borrowDate ||
        result.errors.returnDate ||
        'Please fix the highlighted errors.';
      UI.showToast(firstError, 'error');
      return;
    }

    UI.clearRequestErrors();

    const requestId = Storage.formatRequestId(state.nextRequestNumber);
    state.nextRequestNumber += 1;

    const newRequest = {
      id: requestId,
      studentName: result.normalized.studentName,
      rollNo: result.normalized.rollNo,
      itemId: result.normalized.itemId,
      quantity: result.normalized.quantity,
      borrowDate: result.normalized.borrowDate,
      returnDate: result.normalized.returnDate,
      status: 'Pending',
      createdAt: new Date().toISOString(),
      returnedOn: null,
      finalFine: null
    };

    state.requests.push(newRequest);
    state.lastRollNo = result.normalized.rollNo;
    Storage.saveState(state);

    document.getElementById('borrow-form').reset();
    document.getElementById('req-qty').value = '1';
    renderAll('');

    successBanner.textContent =
      'Request ' + requestId + ' submitted! Status is Pending until approved by Lab Desk.';
    successBanner.hidden = false;
    UI.showToast('Request ' + requestId + ' submitted.', 'success');
  }

  function handleCancelRequest(requestId) {
    const req = state.requests.find(function (r) {
      return r.id === requestId;
    });
    const check = Validation.validateCancel(req);
    if (!check.ok) {
      UI.showToast(check.error, 'error');
      return;
    }

    UI.showConfirmModal({
      title: 'Cancel Request ' + req.id + '?',
      message: 'Are you sure you want to cancel this pending request? This cannot be undone.',
      confirmLabel: 'Yes, Cancel Request',
      cancelLabel: 'Keep Pending'
    }).then(function (confirmed) {
      if (!confirmed) return;

      // Re-verify status at confirmation time to prevent race/double action
      const recheck = Validation.validateCancel(req);
      if (!recheck.ok) {
        UI.showToast(recheck.error, 'error');
        renderAll();
        return;
      }

      req.status = 'Cancelled';
      Storage.saveState(state);
      renderAll();
      UI.showToast('Request ' + req.id + ' cancelled.', 'success');
    });
  }

  function handleApproveRequest(requestId) {
    const req = state.requests.find(function (r) {
      return r.id === requestId;
    });
    const item = req
      ? state.items.find(function (it) {
          return it.id === req.itemId;
        })
      : null;

    const check = Validation.validateApprove(req, item);
    if (!check.ok) {
      UI.showToast(check.error, 'error');
      return;
    }

    req.status = 'Approved';
    item.availableUnits -= req.quantity;
    Storage.saveState(state);
    renderAll();
    UI.showToast('Approved ' + req.id + ' (' + req.quantity + ' × ' + item.name + ').', 'success');
  }

  function handleRejectRequest(requestId) {
    const req = state.requests.find(function (r) {
      return r.id === requestId;
    });

    const check = Validation.validateReject(req);
    if (!check.ok) {
      UI.showToast(check.error, 'error');
      return;
    }

    req.status = 'Rejected';
    Storage.saveState(state);
    renderAll();
    UI.showToast('Rejected request ' + req.id + '.', 'success');
  }

  function handleReturnRequest(requestId) {
    const req = state.requests.find(function (r) {
      return r.id === requestId;
    });
    const item = req
      ? state.items.find(function (it) {
          return it.id === req.itemId;
        })
      : null;

    const check = Validation.validateMarkReturned(req, item);
    if (!check.ok) {
      UI.showToast(check.error, 'error');
      return;
    }

    const returnedOn = Storage.getToday(state.settings);
    const frozenFine = Validation.computeFine(req.returnDate, returnedOn);

    req.status = 'Returned';
    req.returnedOn = returnedOn;
    req.finalFine = frozenFine;
    item.availableUnits = Math.min(item.totalUnits, item.availableUnits + req.quantity);

    Storage.saveState(state);
    renderAll();

    const fineMsg = frozenFine > 0 ? ' Final fine recorded: Rs. ' + frozenFine + '.' : '';
    UI.showToast('Marked ' + req.id + ' as Returned.' + fineMsg, 'success');
  }

  function handleExportCSV() {
    if (state.requests.length === 0) {
      UI.showToast('No requests available to export.', 'error');
      return;
    }

    const today = Storage.getToday(state.settings);
    const csv = Storage.buildRequestsCSV(state.requests, state.items, today, Validation);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.download = 'labkit-requests-' + today + '.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    UI.showToast('Exported ' + state.requests.length + ' request(s) to CSV.', 'success');
  }

  function bindEvents() {
    // Navigation tabs (desktop & mobile)
    document.querySelectorAll('[data-view]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        switchView(btn.getAttribute('data-view'));
      });
    });

    // Today date tools panel toggle
    const todayPillBtn = document.getElementById('today-pill-btn');
    const toolsPanel = document.getElementById('date-tools-panel');
    todayPillBtn.addEventListener('click', function () {
      const nextHidden = !toolsPanel.hidden;
      toolsPanel.hidden = nextHidden;
      todayPillBtn.setAttribute('aria-expanded', String(!nextHidden));
    });

    // Today date override change
    document.getElementById('today-override-input').addEventListener('change', function (e) {
      const val = e.target.value;
      if (!val) {
        state.settings.todayOverride = null;
        Storage.saveState(state);
        renderAll();
        UI.showToast('Today date reset to real date (' + Storage.getToday(state.settings) + ').', 'success');
        return;
      }

      if (!Storage.isValidDateString(val)) {
        UI.showToast('Invalid date format.', 'error');
        return;
      }

      state.settings.todayOverride = val;
      Storage.saveState(state);
      renderAll();
      UI.showToast('Simulated today date set to ' + val + '.', 'success');
    });

    document.getElementById('reset-today-btn').addEventListener('click', function () {
      state.settings.todayOverride = null;
      Storage.saveState(state);
      renderAll();
      UI.showToast('Today date reset to ' + Storage.getToday(state.settings) + '.', 'success');
    });

    // Dark mode toggle
    document.getElementById('theme-toggle-btn').addEventListener('click', function () {
      state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark';
      Storage.saveState(state);
      UI.renderHeader(state);
    });

    // Reset demo data
    document.getElementById('reset-demo-btn').addEventListener('click', function () {
      UI.showConfirmModal({
        title: 'Reset Demo Data?',
        message: 'This will restore the seeded equipment list, clear all requests, and reset the simulated date.',
        confirmLabel: 'Reset Demo Data',
        cancelLabel: 'Cancel'
      }).then(function (confirmed) {
        if (!confirmed) return;
        state = Storage.resetDemoState(state.settings.theme);
        document.getElementById('borrow-form').reset();
        document.getElementById('req-qty').value = '1';
        document.getElementById('request-success-banner').hidden = true;
        UI.clearRequestErrors();
        renderAll('');
        UI.showToast('Demo data restored to defaults.', 'success');
      });
    });

    // Equipment filters
    document.getElementById('equip-search').addEventListener('input', function (e) {
      equipmentFilters.search = e.target.value;
      UI.renderEquipmentView(state, equipmentFilters);
    });

    document.getElementById('equip-category').addEventListener('change', function (e) {
      equipmentFilters.category = e.target.value;
      UI.renderEquipmentView(state, equipmentFilters);
    });

    document.getElementById('equip-available-only').addEventListener('change', function (e) {
      equipmentFilters.availableOnly = e.target.checked;
      UI.renderEquipmentView(state, equipmentFilters);
    });

    // Request form handlers
    document.getElementById('borrow-form').addEventListener('submit', handleBorrowSubmit);

    document.getElementById('req-borrow-date').addEventListener('change', function () {
      UI.syncRequestDateMins(state);
    });

    document.getElementById('req-clear-btn').addEventListener('click', function () {
      document.getElementById('borrow-form').reset();
      document.getElementById('req-qty').value = '1';
      document.getElementById('request-success-banner').hidden = true;
      UI.clearRequestErrors();
      UI.syncRequestDateMins(state);
    });

    // My Requests lookup
    document.getElementById('my-requests-lookup-form').addEventListener('submit', function (e) {
      e.preventDefault();
      const roll = Validation.normalizeRollNo(document.getElementById('my-roll-input').value);
      state.lastRollNo = roll;
      Storage.saveState(state);
      UI.renderMyRequestsView(state);
    });

    // Lab Desk filters & CSV export
    document.getElementById('desk-search').addEventListener('input', function (e) {
      deskFilters.search = e.target.value;
      UI.renderLabDeskView(state, deskFilters);
    });

    document.getElementById('desk-status-filter').addEventListener('change', function (e) {
      deskFilters.status = e.target.value;
      UI.renderLabDeskView(state, deskFilters);
    });

    document.getElementById('export-csv-btn').addEventListener('click', handleExportCSV);

    // Delegated action buttons across views
    document.querySelector('.main-content').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;

      const action = btn.getAttribute('data-action');
      const itemId = btn.getAttribute('data-item-id');
      const requestId = btn.getAttribute('data-request-id');

      if (action === 'request-item' && itemId) {
        const item = state.items.find(function (it) {
          return it.id === itemId;
        });
        if (!item || item.availableUnits <= 0) {
          UI.showToast('Selected item is Out of Stock.', 'error');
          return;
        }
        switchView('request', { preselectItemId: itemId });
      } else if (action === 'cancel-request' && requestId) {
        handleCancelRequest(requestId);
      } else if (action === 'approve-request' && requestId) {
        handleApproveRequest(requestId);
      } else if (action === 'reject-request' && requestId) {
        handleRejectRequest(requestId);
      } else if (action === 'return-request' && requestId) {
        handleReturnRequest(requestId);
      }
    });
  }

  function init() {
    bindEvents();
    renderAll();
    switchView(currentView);
  }

  init();
})(window);
