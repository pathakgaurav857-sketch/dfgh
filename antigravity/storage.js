/**
 * storage.js — Data seed, localStorage persistence, safe date utilities, and CSV export.
 * Exposed via window.LabKitStorage so the app runs cleanly from file:// or any static host.
 */
(function (global) {
  'use strict';

  const STORAGE_KEYS = {
    ITEMS: 'labkit_items',
    REQUESTS: 'labkit_requests',
    COUNTER: 'labkit_request_counter',
    SETTINGS: 'labkit_settings',
    LAST_ROLL: 'labkit_last_roll'
  };

  const VALID_STATUSES = ['Pending', 'Approved', 'Rejected', 'Returned', 'Cancelled'];
  const MS_PER_DAY = 86400000;

  /**
   * Default seeded lab inventory (14 items across 5 categories).
   * Includes 1 item at 0 availableUnits (Out of Stock) and 1 item at exactly 1 availableUnit.
   */
  const SEED_ITEMS = [
    { id: 'ITM-01', name: 'Arduino Uno R3', category: 'Microcontrollers', totalUnits: 6, availableUnits: 6 },
    { id: 'ITM-02', name: 'Raspberry Pi 4 Model B', category: 'Microcontrollers', totalUnits: 3, availableUnits: 0 },
    { id: 'ITM-03', name: 'ESP32 DevKit V1', category: 'Microcontrollers', totalUnits: 5, availableUnits: 5 },
    { id: 'ITM-04', name: 'Ultrasonic Sensor (HC-SR04)', category: 'Sensors', totalUnits: 8, availableUnits: 8 },
    { id: 'ITM-05', name: 'DHT11 Temp & Humidity Sensor', category: 'Sensors', totalUnits: 6, availableUnits: 6 },
    { id: 'ITM-06', name: 'IR Obstacle Avoidance Sensor', category: 'Sensors', totalUnits: 4, availableUnits: 4 },
    { id: 'ITM-07', name: 'Digital Multimeter', category: 'Instruments', totalUnits: 4, availableUnits: 4 },
    { id: 'ITM-08', name: 'Digital Oscilloscope', category: 'Instruments', totalUnits: 2, availableUnits: 1 },
    { id: 'ITM-09', name: 'DC Bench Power Supply', category: 'Instruments', totalUnits: 2, availableUnits: 2 },
    { id: 'ITM-10', name: 'Soldering Iron Station', category: 'Tools', totalUnits: 3, availableUnits: 3 },
    { id: 'ITM-11', name: 'Wire Stripper & Pliers Set', category: 'Tools', totalUnits: 4, availableUnits: 4 },
    { id: 'ITM-12', name: 'Full-Size Breadboard (830pt)', category: 'Components', totalUnits: 10, availableUnits: 10 },
    { id: 'ITM-13', name: 'Jumper Wire Kit (M-M / M-F / F-F)', category: 'Components', totalUnits: 12, availableUnits: 12 },
    { id: 'ITM-14', name: 'SG90 Micro Servo Motor', category: 'Components', totalUnits: 8, availableUnits: 8 }
  ];

  function cloneSeedItems() {
    return SEED_ITEMS.map(function (item) {
      return Object.assign({}, item);
    });
  }

  /**
   * Parses a "YYYY-MM-DD" string into UTC midnight milliseconds.
   * Returns null if invalid or non-existent calendar date (e.g. 2026-02-30).
   */
  function parseDateUTC(dateStr) {
    if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      return null;
    }
    const parts = dateStr.split('-');
    const year = Number(parts[0]);
    const month = Number(parts[1]);
    const day = Number(parts[2]);

    if (month < 1 || month > 12 || day < 1 || day > 31) {
      return null;
    }

    const utcMs = Date.UTC(year, month - 1, day);
    const dt = new Date(utcMs);

    if (
      dt.getUTCFullYear() !== year ||
      dt.getUTCMonth() !== month - 1 ||
      dt.getUTCDate() !== day
    ) {
      return null;
    }

    return utcMs;
  }

  function isValidDateString(dateStr) {
    return parseDateUTC(dateStr) !== null;
  }

  /**
   * Whole-day difference: toDateStr - fromDateStr.
   * Positive when toDateStr is after fromDateStr.
   */
  function diffDays(fromDateStr, toDateStr) {
    const fromMs = parseDateUTC(fromDateStr);
    const toMs = parseDateUTC(toDateStr);
    if (fromMs === null || toMs === null) {
      return null;
    }
    return Math.round((toMs - fromMs) / MS_PER_DAY);
  }

  /**
   * Returns today's real local calendar date as "YYYY-MM-DD".
   */
  function getRealToday() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return year + '-' + month + '-' + day;
  }

  /**
   * Single source of truth for "today" across the entire app.
   */
  function getToday(settings) {
    if (settings && settings.todayOverride && isValidDateString(settings.todayOverride)) {
      return settings.todayOverride;
    }
    return getRealToday();
  }

  function formatRequestId(counterNum) {
    return 'LK-' + String(counterNum).padStart(4, '0');
  }

  function isValidItem(item) {
    return (
      item &&
      typeof item.id === 'string' &&
      item.id.length > 0 &&
      typeof item.name === 'string' &&
      item.name.length > 0 &&
      typeof item.category === 'string' &&
      item.category.length > 0 &&
      Number.isInteger(item.totalUnits) &&
      item.totalUnits >= 0 &&
      Number.isInteger(item.availableUnits) &&
      item.availableUnits >= 0 &&
      item.availableUnits <= item.totalUnits
    );
  }

  function isValidRequest(req) {
    return (
      req &&
      typeof req.id === 'string' &&
      req.id.length > 0 &&
      typeof req.studentName === 'string' &&
      typeof req.rollNo === 'string' &&
      typeof req.itemId === 'string' &&
      Number.isInteger(req.quantity) &&
      req.quantity >= 1 &&
      isValidDateString(req.borrowDate) &&
      isValidDateString(req.returnDate) &&
      VALID_STATUSES.indexOf(req.status) !== -1 &&
      (req.returnedOn === null || isValidDateString(req.returnedOn)) &&
      (req.finalFine === null || (typeof req.finalFine === 'number' && !Number.isNaN(req.finalFine) && req.finalFine >= 0))
    );
  }

  function safeReadJSON(key) {
    try {
      const raw = global.localStorage.getItem(key);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (err) {
      return null;
    }
  }

  function safeWriteJSON(key, value) {
    try {
      global.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      return false;
    }
  }

  /**
   * Loads state from localStorage, gracefully recovering from empty or corrupted entries.
   */
  function loadState() {
    const rawItems = safeReadJSON(STORAGE_KEYS.ITEMS);
    const itemsValid = Array.isArray(rawItems) && rawItems.length > 0 && rawItems.every(isValidItem);
    const items = itemsValid ? rawItems : cloneSeedItems();

    const rawRequests = safeReadJSON(STORAGE_KEYS.REQUESTS);
    const requestsValid = Array.isArray(rawRequests) && rawRequests.every(isValidRequest);
    const requests = requestsValid ? rawRequests : [];

    // Ensure counter is at least 1 and never collides with existing LK-XXXX IDs
    let maxExisting = 0;
    requests.forEach(function (req) {
      const match = /^LK-(\d+)$/.exec(req.id);
      if (match) {
        const n = Number(match[1]);
        if (n > maxExisting) maxExisting = n;
      }
    });

    const rawCounter = safeReadJSON(STORAGE_KEYS.COUNTER);
    let nextRequestNumber = Number.isInteger(rawCounter) && rawCounter >= 1 ? rawCounter : 1;
    if (nextRequestNumber <= maxExisting) {
      nextRequestNumber = maxExisting + 1;
    }

    const rawSettings = safeReadJSON(STORAGE_KEYS.SETTINGS);
    const settings = {
      todayOverride:
        rawSettings && isValidDateString(rawSettings.todayOverride) ? rawSettings.todayOverride : null,
      theme: rawSettings && rawSettings.theme === 'dark' ? 'dark' : 'light'
    };

    let lastRollNo = '';
    try {
      const storedRoll = global.localStorage.getItem(STORAGE_KEYS.LAST_ROLL);
      if (typeof storedRoll === 'string') {
        lastRollNo = storedRoll.trim().toUpperCase();
      }
    } catch (err) {
      lastRollNo = '';
    }

    const state = {
      items: items,
      requests: requests,
      nextRequestNumber: nextRequestNumber,
      settings: settings,
      lastRollNo: lastRollNo
    };

    // Persist repaired defaults on first load or recovery from corruption
    if (!itemsValid || !requestsValid) {
      saveState(state);
    }

    return state;
  }

  function saveState(state) {
    safeWriteJSON(STORAGE_KEYS.ITEMS, state.items);
    safeWriteJSON(STORAGE_KEYS.REQUESTS, state.requests);
    safeWriteJSON(STORAGE_KEYS.COUNTER, state.nextRequestNumber);
    safeWriteJSON(STORAGE_KEYS.SETTINGS, state.settings);
    try {
      global.localStorage.setItem(STORAGE_KEYS.LAST_ROLL, state.lastRollNo || '');
    } catch (err) {
      // Ignore storage quota errors
    }
  }

  function resetDemoState(currentTheme) {
    const fresh = {
      items: cloneSeedItems(),
      requests: [],
      nextRequestNumber: 1,
      settings: {
        todayOverride: null,
        theme: currentTheme === 'dark' ? 'dark' : 'light'
      },
      lastRollNo: ''
    };
    saveState(fresh);
    return fresh;
  }

  function csvEscape(value) {
    const str = value === null || value === undefined ? '' : String(value);
    if (/[",\n\r]/.test(str)) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  function buildRequestsCSV(requests, items, today, helpers) {
    const itemById = {};
    items.forEach(function (item) {
      itemById[item.id] = item;
    });

    const headers = [
      'Request ID',
      'Student Name',
      'Roll No',
      'Item ID',
      'Item Name',
      'Quantity',
      'Borrow Date',
      'Return Date',
      'Status',
      'Overdue',
      'Returned On',
      'Fine (Rs.)',
      'Created At'
    ];

    const rows = [headers.map(csvEscape).join(',')];

    requests.forEach(function (req) {
      const item = itemById[req.itemId];
      const overdue = helpers.isOverdue(req, today);
      const fine = helpers.getDisplayFine(req, today);
      const line = [
        req.id,
        req.studentName,
        req.rollNo,
        req.itemId,
        item ? item.name : 'Unknown Item',
        req.quantity,
        req.borrowDate,
        req.returnDate,
        req.status,
        overdue ? 'Yes' : 'No',
        req.returnedOn || '',
        fine,
        req.createdAt || ''
      ];
      rows.push(line.map(csvEscape).join(','));
    });

    return rows.join('\n');
  }

  global.LabKitStorage = {
    SEED_ITEMS: SEED_ITEMS,
    parseDateUTC: parseDateUTC,
    isValidDateString: isValidDateString,
    diffDays: diffDays,
    getRealToday: getRealToday,
    getToday: getToday,
    formatRequestId: formatRequestId,
    loadState: loadState,
    saveState: saveState,
    resetDemoState: resetDemoState,
    buildRequestsCSV: buildRequestsCSV
  };
})(window);
