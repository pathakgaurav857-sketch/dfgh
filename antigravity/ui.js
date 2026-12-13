/**
 * ui.js — DOM rendering for all 4 views, status badges, inline errors,
 * toasts, and accessible confirmation modal.
 */
(function (global) {
  'use strict';

  function escapeHTML(str) {
    return String(str === undefined || str === null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getItemMap(items) {
    const map = {};
    items.forEach(function (item) {
      map[item.id] = item;
    });
    return map;
  }

  /**
   * Returns requests ordered newest first (highest numeric ID / latest created first).
   */
  function sortRequestsNewestFirst(requests) {
    return requests.slice().sort(function (a, b) {
      const aMatch = /^LK-(\d+)$/.exec(a.id);
      const bMatch = /^LK-(\d+)$/.exec(b.id);
      if (aMatch && bMatch) {
        return Number(bMatch[1]) - Number(aMatch[1]);
      }
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });
  }

  function renderStatusBadges(req, today) {
    const Validation = global.LabKitValidation;
    const statusClassMap = {
      Pending: 'badge-pending',
      Approved: 'badge-approved',
      Rejected: 'badge-rejected',
      Returned: 'badge-returned',
      Cancelled: 'badge-cancelled'
    };
    const cls = statusClassMap[req.status] || 'badge-cancelled';
    let html = '<span class="badge ' + cls + '">' + escapeHTML(req.status) + '</span>';

    if (Validation.isOverdue(req, today)) {
      const days = Validation.getOverdueDays(req, today);
      html +=
        ' <span class="badge badge-overdue">Overdue (' +
        days +
        (days === 1 ? ' day' : ' days') +
        ')</span>';
    }

    return '<div class="badge-group">' + html + '</div>';
  }

  function renderFineCell(req, today) {
    const Validation = global.LabKitValidation;
    const fine = Validation.getDisplayFine(req, today);

    if (req.status === 'Returned') {
      if (fine > 0) {
        return '<span class="fine-frozen">Rs. ' + fine + '</span> <span class="muted">(Final)</span>';
      }
      return '<span class="muted">Rs. 0</span>';
    }

    if (Validation.isOverdue(req, today)) {
      return '<span class="fine-text">Rs. ' + fine + '</span>';
    }

    return '<span class="muted">—</span>';
  }

  function renderHeader(state) {
    const Storage = global.LabKitStorage;
    const today = Storage.getToday(state.settings);
    const hasOverride = Boolean(
      state.settings.todayOverride && Storage.isValidDateString(state.settings.todayOverride)
    );

    document.getElementById('header-today-date').textContent = today;
    document.getElementById('header-override-tag').hidden = !hasOverride;
    document.getElementById('today-override-input').value = hasOverride
      ? state.settings.todayOverride
      : '';
    document.getElementById('form-today-hint').textContent = today;

    const theme = state.settings.theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', theme);
    const themeIcon = document.getElementById('theme-toggle-icon');
    const themeBtn = document.getElementById('theme-toggle-btn');
    if (theme === 'dark') {
      themeIcon.textContent = 'Light';
      themeBtn.setAttribute('aria-label', 'Switch to light mode');
    } else {
      themeIcon.textContent = 'Dark';
      themeBtn.setAttribute('aria-label', 'Switch to dark mode');
    }
  }

  function renderEquipmentView(state, filters) {
    const categorySelect = document.getElementById('equip-category');
    const currentCategory = filters.category || 'all';

    // Build category options dynamically from items
    const categories = [];
    state.items.forEach(function (item) {
      if (categories.indexOf(item.category) === -1) {
        categories.push(item.category);
      }
    });

    let catOptionsHtml = '<option value="all">All Categories</option>';
    categories.forEach(function (cat) {
      const selected = cat === currentCategory ? ' selected' : '';
      catOptionsHtml += '<option value="' + escapeHTML(cat) + '"' + selected + '>' + escapeHTML(cat) + '</option>';
    });
    categorySelect.innerHTML = catOptionsHtml;

    const searchTerm = (filters.search || '').trim().toLowerCase();
    const availableOnly = Boolean(filters.availableOnly);

    const filtered = state.items.filter(function (item) {
      const matchesSearch = !searchTerm || item.name.toLowerCase().indexOf(searchTerm) !== -1;
      const matchesCategory = currentCategory === 'all' || item.category === currentCategory;
      const matchesAvail = !availableOnly || item.availableUnits > 0;
      return matchesSearch && matchesCategory && matchesAvail;
    });

    const countEl = document.getElementById('equipment-count-info');
    countEl.textContent = 'Showing ' + filtered.length + ' of ' + state.items.length + ' items';

    const tableWrap = document.getElementById('equipment-table-wrap');
    const tableBody = document.getElementById('equipment-table-body');
    const cardsEl = document.getElementById('equipment-cards');
    const emptyEl = document.getElementById('equipment-empty');

    if (filtered.length === 0) {
      tableWrap.hidden = true;
      cardsEl.hidden = true;
      emptyEl.hidden = false;
      tableBody.innerHTML = '';
      cardsEl.innerHTML = '';
      return;
    }

    tableWrap.hidden = false;
    cardsEl.hidden = false;
    emptyEl.hidden = true;

    tableBody.innerHTML = filtered
      .map(function (item) {
        const outOfStock = item.availableUnits <= 0;
        const badge = outOfStock
          ? '<span class="badge badge-out-of-stock">Out of Stock</span>'
          : '<span class="badge badge-instock">Available</span>';
        const btnDisabled = outOfStock ? ' disabled' : '';

        return (
          '<tr>' +
          '<td><strong>' + escapeHTML(item.name) + '</strong></td>' +
          '<td>' + escapeHTML(item.category) + '</td>' +
          '<td>' + item.availableUnits + ' / ' + item.totalUnits + '</td>' +
          '<td>' + badge + '</td>' +
          '<td class="col-actions">' +
          '<button type="button" class="btn btn-primary btn-sm" data-action="request-item" data-item-id="' +
          escapeHTML(item.id) +
          '"' +
          btnDisabled +
          '>Request</button>' +
          '</td>' +
          '</tr>'
        );
      })
      .join('');

    cardsEl.innerHTML = filtered
      .map(function (item) {
        const outOfStock = item.availableUnits <= 0;
        const badge = outOfStock
          ? '<span class="badge badge-out-of-stock">Out of Stock</span>'
          : '<span class="badge badge-instock">Available</span>';
        const btnDisabled = outOfStock ? ' disabled' : '';

        return (
          '<article class="card item-card">' +
          '<div class="item-card-top">' +
          '<div>' +
          '<h3 class="item-card-title">' + escapeHTML(item.name) + '</h3>' +
          '<div class="item-card-meta">' + escapeHTML(item.category) + '</div>' +
          '</div>' +
          badge +
          '</div>' +
          '<div class="item-card-details">' +
          '<div><span class="detail-label">Available</span><strong>' + item.availableUnits + '</strong></div>' +
          '<div><span class="detail-label">Total Units</span><strong>' + item.totalUnits + '</strong></div>' +
          '</div>' +
          '<div class="item-card-actions">' +
          '<button type="button" class="btn btn-primary" data-action="request-item" data-item-id="' +
          escapeHTML(item.id) +
          '"' +
          btnDisabled +
          '>Request</button>' +
          '</div>' +
          '</article>'
        );
      })
      .join('');
  }

  function renderRequestFormOptions(state, preferredItemId) {
    const selectEl = document.getElementById('req-item');
    const currentValue = preferredItemId !== undefined ? preferredItemId : selectEl.value;

    let optionsHtml = '<option value="">-- Select an item --</option>';
    state.items.forEach(function (item) {
      const availLabel =
        item.availableUnits <= 0
          ? '0 available — Out of Stock'
          : item.availableUnits + ' of ' + item.totalUnits + ' available';
      const selected = item.id === currentValue ? ' selected' : '';
      optionsHtml +=
        '<option value="' +
        escapeHTML(item.id) +
        '"' +
        selected +
        '>' +
        escapeHTML(item.name) +
        ' (' +
        escapeHTML(availLabel) +
        ')</option>';
    });
    selectEl.innerHTML = optionsHtml;

    syncRequestDateMins(state);
  }

  function syncRequestDateMins(state) {
    const today = global.LabKitStorage.getToday(state.settings);
    const borrowInput = document.getElementById('req-borrow-date');
    const returnInput = document.getElementById('req-return-date');

    borrowInput.min = today;
    returnInput.min = borrowInput.value || today;
    document.getElementById('form-today-hint').textContent = today;
  }

  function clearRequestErrors() {
    const fieldMap = [
      ['req-name', 'err-req-name'],
      ['req-roll', 'err-req-roll'],
      ['req-item', 'err-req-item'],
      ['req-qty', 'err-req-qty'],
      ['req-borrow-date', 'err-req-borrow-date'],
      ['req-return-date', 'err-req-return-date']
    ];

    fieldMap.forEach(function (pair) {
      const inputEl = document.getElementById(pair[0]);
      const errEl = document.getElementById(pair[1]);
      if (inputEl) inputEl.classList.remove('input-invalid');
      if (errEl) errEl.textContent = '';
    });

    const generalErr = document.getElementById('request-general-error');
    generalErr.hidden = true;
    generalErr.textContent = '';
  }

  function showRequestErrors(errors) {
    clearRequestErrors();

    const errorMapping = [
      ['studentName', 'req-name', 'err-req-name'],
      ['rollNo', 'req-roll', 'err-req-roll'],
      ['itemId', 'req-item', 'err-req-item'],
      ['quantity', 'req-qty', 'err-req-qty'],
      ['borrowDate', 'req-borrow-date', 'err-req-borrow-date'],
      ['returnDate', 'req-return-date', 'err-req-return-date']
    ];

    errorMapping.forEach(function (entry) {
      const key = entry[0];
      const inputEl = document.getElementById(entry[1]);
      const errEl = document.getElementById(entry[2]);
      if (errors[key]) {
        if (inputEl) inputEl.classList.add('input-invalid');
        if (errEl) errEl.textContent = errors[key];
      }
    });

    if (errors.general) {
      const generalErr = document.getElementById('request-general-error');
      generalErr.textContent = errors.general;
      generalErr.hidden = false;
    }
  }

  function renderMyRequestsView(state) {
    const Validation = global.LabKitValidation;
    const today = global.LabKitStorage.getToday(state.settings);
    const rollInput = document.getElementById('my-roll-input');
    const activeRoll = Validation.normalizeRollNo(state.lastRollNo || '');

    if (rollInput.value.trim().toUpperCase() !== activeRoll) {
      rollInput.value = activeRoll;
    }

    const metaEl = document.getElementById('my-requests-meta');
    const tableWrap = document.getElementById('my-requests-table-wrap');
    const tableBody = document.getElementById('my-requests-table-body');
    const cardsEl = document.getElementById('my-requests-cards');
    const emptyEl = document.getElementById('my-requests-empty');
    const emptyTitle = document.getElementById('my-requests-empty-title');
    const emptyDesc = document.getElementById('my-requests-empty-desc');

    if (!activeRoll) {
      metaEl.textContent = '';
      tableWrap.hidden = true;
      cardsEl.hidden = true;
      tableBody.innerHTML = '';
      cardsEl.innerHTML = '';
      emptyEl.hidden = false;
      emptyTitle.textContent = 'Enter your Roll Number';
      emptyDesc.textContent = 'Type your roll number above and click View Requests to see your borrowing history.';
      return;
    }

    const itemById = getItemMap(state.items);
    const mine = sortRequestsNewestFirst(
      state.requests.filter(function (req) {
        return req.rollNo === activeRoll;
      })
    );

    metaEl.textContent =
      'Showing ' + mine.length + ' request(s) for ' + activeRoll;

    if (mine.length === 0) {
      tableWrap.hidden = true;
      cardsEl.hidden = true;
      tableBody.innerHTML = '';
      cardsEl.innerHTML = '';
      emptyEl.hidden = false;
      emptyTitle.textContent = 'No requests found for ' + activeRoll;
      emptyDesc.textContent = 'Submit a request from the Equipment or Request tab to see it here.';
      return;
    }

    tableWrap.hidden = false;
    cardsEl.hidden = false;
    emptyEl.hidden = true;

    tableBody.innerHTML = mine
      .map(function (req) {
        const item = itemById[req.itemId];
        const itemName = item ? item.name : 'Unknown Item';
        const cancelBtn =
          req.status === 'Pending'
            ? '<button type="button" class="btn btn-danger-outline btn-sm" data-action="cancel-request" data-request-id="' +
              escapeHTML(req.id) +
              '">Cancel</button>'
            : '<span class="muted">—</span>';

        return (
          '<tr>' +
          '<td><strong>' + escapeHTML(req.id) + '</strong></td>' +
          '<td>' + escapeHTML(itemName) + '</td>' +
          '<td>' + req.quantity + '</td>' +
          '<td>' + escapeHTML(req.borrowDate) + '</td>' +
          '<td>' + escapeHTML(req.returnDate) + '</td>' +
          '<td>' + renderStatusBadges(req, today) + '</td>' +
          '<td>' + renderFineCell(req, today) + '</td>' +
          '<td class="col-actions">' + cancelBtn + '</td>' +
          '</tr>'
        );
      })
      .join('');

    cardsEl.innerHTML = mine
      .map(function (req) {
        const item = itemById[req.itemId];
        const itemName = item ? item.name : 'Unknown Item';
        const cancelBtn =
          req.status === 'Pending'
            ? '<div class="item-card-actions">' +
              '<button type="button" class="btn btn-danger-outline" data-action="cancel-request" data-request-id="' +
              escapeHTML(req.id) +
              '">Cancel Request</button>' +
              '</div>'
            : '';

        return (
          '<article class="card item-card">' +
          '<div class="item-card-top">' +
          '<div>' +
          '<h3 class="item-card-title">' + escapeHTML(req.id) + ' — ' + escapeHTML(itemName) + '</h3>' +
          '<div class="item-card-meta">Qty: ' + req.quantity + '</div>' +
          '</div>' +
          renderStatusBadges(req, today) +
          '</div>' +
          '<div class="item-card-details">' +
          '<div><span class="detail-label">Borrow Date</span><strong>' + escapeHTML(req.borrowDate) + '</strong></div>' +
          '<div><span class="detail-label">Return Date</span><strong>' + escapeHTML(req.returnDate) + '</strong></div>' +
          '<div><span class="detail-label">Fine</span><div>' + renderFineCell(req, today) + '</div></div>' +
          (req.returnedOn
            ? '<div><span class="detail-label">Returned On</span><strong>' + escapeHTML(req.returnedOn) + '</strong></div>'
            : '') +
          '</div>' +
          cancelBtn +
          '</article>'
        );
      })
      .join('');
  }

  function renderLabDeskDashboard(state, today) {
    const Validation = global.LabKitValidation;
    const itemById = getItemMap(state.items);

    let pendingCount = 0;
    let unitsIssued = 0;
    let overdueCount = 0;
    const itemBorrowTotals = {};

    state.requests.forEach(function (req) {
      if (req.status === 'Pending') pendingCount += 1;
      if (req.status === 'Approved') unitsIssued += req.quantity;
      if (Validation.isOverdue(req, today)) overdueCount += 1;

      if (req.status === 'Approved' || req.status === 'Returned') {
        itemBorrowTotals[req.itemId] = (itemBorrowTotals[req.itemId] || 0) + req.quantity;
      }
    });

    let topItemName = '—';
    let topCount = 0;
    Object.keys(itemBorrowTotals).forEach(function (itemId) {
      if (itemBorrowTotals[itemId] > topCount) {
        topCount = itemBorrowTotals[itemId];
        topItemName = itemById[itemId] ? itemById[itemId].name : itemId;
      }
    });

    document.getElementById('stat-pending').textContent = String(pendingCount);
    document.getElementById('stat-issued').textContent = String(unitsIssued);
    document.getElementById('stat-overdue').textContent = String(overdueCount);
    document.getElementById('stat-top-item').textContent =
      topCount > 0 ? topItemName + ' (' + topCount + ')' : '—';
  }

  function renderLabDeskView(state, filters) {
    const Validation = global.LabKitValidation;
    const today = global.LabKitStorage.getToday(state.settings);
    const itemById = getItemMap(state.items);

    renderLabDeskDashboard(state, today);

    const statusFilter = filters.status || 'All';
    const searchTerm = (filters.search || '').trim().toLowerCase();

    const ordered = sortRequestsNewestFirst(state.requests);
    const filtered = ordered.filter(function (req) {
      let matchesStatus = true;
      if (statusFilter === 'Overdue') {
        matchesStatus = Validation.isOverdue(req, today);
      } else if (statusFilter !== 'All') {
        matchesStatus = req.status === statusFilter;
      }

      const matchesSearch =
        !searchTerm ||
        req.id.toLowerCase().indexOf(searchTerm) !== -1 ||
        req.rollNo.toLowerCase().indexOf(searchTerm) !== -1 ||
        req.studentName.toLowerCase().indexOf(searchTerm) !== -1;

      return matchesStatus && matchesSearch;
    });

    document.getElementById('desk-count-info').textContent =
      'Showing ' + filtered.length + ' of ' + state.requests.length + ' request(s)';

    const tableWrap = document.getElementById('desk-table-wrap');
    const tableBody = document.getElementById('desk-table-body');
    const cardsEl = document.getElementById('desk-cards');
    const emptyEl = document.getElementById('desk-empty');

    if (filtered.length === 0) {
      tableWrap.hidden = true;
      cardsEl.hidden = true;
      emptyEl.hidden = false;
      tableBody.innerHTML = '';
      cardsEl.innerHTML = '';
      return;
    }

    tableWrap.hidden = false;
    cardsEl.hidden = false;
    emptyEl.hidden = true;

    function renderDeskActions(req, mobile) {
      const btnCls = mobile ? 'btn' : 'btn btn-sm';
      if (req.status === 'Pending') {
        return (
          '<button type="button" class="' + btnCls + ' btn-success" data-action="approve-request" data-request-id="' +
          escapeHTML(req.id) +
          '">Approve</button>' +
          '<button type="button" class="' + btnCls + ' btn-danger-outline" data-action="reject-request" data-request-id="' +
          escapeHTML(req.id) +
          '">Reject</button>'
        );
      }
      if (req.status === 'Approved') {
        return (
          '<button type="button" class="' + btnCls + ' btn-primary" data-action="return-request" data-request-id="' +
          escapeHTML(req.id) +
          '">Mark Returned</button>'
        );
      }
      return mobile ? '' : '<span class="muted">—</span>';
    }

    tableBody.innerHTML = filtered
      .map(function (req) {
        const item = itemById[req.itemId];
        const itemLabel = item
          ? escapeHTML(item.name) + ' <span class="muted">(' + item.availableUnits + ' avail)</span>'
          : 'Unknown Item';
        const datesHtml =
          escapeHTML(req.borrowDate) +
          ' → ' +
          escapeHTML(req.returnDate) +
          (req.returnedOn ? '<div class="field-hint">Returned: ' + escapeHTML(req.returnedOn) + '</div>' : '');

        return (
          '<tr>' +
          '<td><strong>' + escapeHTML(req.id) + '</strong></td>' +
          '<td><div>' + escapeHTML(req.studentName) + '</div><div class="field-hint">' + escapeHTML(req.rollNo) + '</div></td>' +
          '<td>' + itemLabel + '</td>' +
          '<td>' + req.quantity + '</td>' +
          '<td>' + datesHtml + '</td>' +
          '<td>' + renderStatusBadges(req, today) + '</td>' +
          '<td>' + renderFineCell(req, today) + '</td>' +
          '<td class="col-actions"><div class="action-row">' + renderDeskActions(req, false) + '</div></td>' +
          '</tr>'
        );
      })
      .join('');

    cardsEl.innerHTML = filtered
      .map(function (req) {
        const item = itemById[req.itemId];
        const itemLabel = item ? item.name + ' (' + item.availableUnits + ' avail)' : 'Unknown Item';
        const actionsHtml = renderDeskActions(req, true);

        return (
          '<article class="card item-card">' +
          '<div class="item-card-top">' +
          '<div>' +
          '<h3 class="item-card-title">' + escapeHTML(req.id) + ' — ' + escapeHTML(req.studentName) + '</h3>' +
          '<div class="item-card-meta">Roll: ' + escapeHTML(req.rollNo) + '</div>' +
          '</div>' +
          renderStatusBadges(req, today) +
          '</div>' +
          '<div class="item-card-details">' +
          '<div><span class="detail-label">Item</span><strong>' + escapeHTML(itemLabel) + '</strong></div>' +
          '<div><span class="detail-label">Quantity</span><strong>' + req.quantity + '</strong></div>' +
          '<div><span class="detail-label">Borrow → Return</span><strong>' + escapeHTML(req.borrowDate) + ' → ' + escapeHTML(req.returnDate) + '</strong></div>' +
          '<div><span class="detail-label">Fine</span><div>' + renderFineCell(req, today) + '</div></div>' +
          (req.returnedOn
            ? '<div><span class="detail-label">Returned On</span><strong>' + escapeHTML(req.returnedOn) + '</strong></div>'
            : '') +
          '</div>' +
          (actionsHtml ? '<div class="item-card-actions">' + actionsHtml + '</div>' : '') +
          '</article>'
        );
      })
      .join('');
  }

  function showToast(message, type) {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = 'toast ' + (type === 'error' ? 'toast-error' : 'toast-success');
    toast.textContent = message;
    container.appendChild(toast);

    global.setTimeout(function () {
      if (toast.parentNode) {
        toast.parentNode.removeChild(toast);
      }
    }, 3800);
  }

  function showConfirmModal(options) {
    return new Promise(function (resolve) {
      const backdrop = document.getElementById('confirm-modal');
      const titleEl = document.getElementById('confirm-modal-title');
      const msgEl = document.getElementById('confirm-modal-message');
      const okBtn = document.getElementById('confirm-modal-ok');
      const cancelBtn = document.getElementById('confirm-modal-cancel');

      titleEl.textContent = options.title || 'Confirm Action';
      msgEl.textContent = options.message || 'Are you sure?';
      okBtn.textContent = options.confirmLabel || 'Confirm';
      cancelBtn.textContent = options.cancelLabel || 'Cancel';

      backdrop.hidden = false;
      cancelBtn.focus();

      function cleanup(result) {
        backdrop.hidden = true;
        okBtn.removeEventListener('click', onOk);
        cancelBtn.removeEventListener('click', onCancel);
        backdrop.removeEventListener('click', onBackdrop);
        document.removeEventListener('keydown', onKey);
        resolve(result);
      }

      function onOk() {
        cleanup(true);
      }
      function onCancel() {
        cleanup(false);
      }
      function onBackdrop(e) {
        if (e.target === backdrop) cleanup(false);
      }
      function onKey(e) {
        if (e.key === 'Escape') cleanup(false);
      }

      okBtn.addEventListener('click', onOk);
      cancelBtn.addEventListener('click', onCancel);
      backdrop.addEventListener('click', onBackdrop);
      document.addEventListener('keydown', onKey);
    });
  }

  global.LabKitUI = {
    renderHeader: renderHeader,
    renderEquipmentView: renderEquipmentView,
    renderRequestFormOptions: renderRequestFormOptions,
    syncRequestDateMins: syncRequestDateMins,
    clearRequestErrors: clearRequestErrors,
    showRequestErrors: showRequestErrors,
    renderMyRequestsView: renderMyRequestsView,
    renderLabDeskView: renderLabDeskView,
    showToast: showToast,
    showConfirmModal: showConfirmModal
  };
})(window);
