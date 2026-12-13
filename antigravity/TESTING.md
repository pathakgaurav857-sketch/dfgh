# LabKit — Manual Testing Checklist

Run these checks in the browser after loading `index.html` (start from clean state via **Reset demo data** in the Today date panel).

## 1. Equipment List & Filters
- [ ] **Seed data present**: At least 12 items load (14 seeded across Microcontrollers, Sensors, Instruments, Tools, Components).
- [ ] **Out of Stock item**: `Raspberry Pi 4 Model B` shows `0 / 3`, an `Out of Stock` badge, and its `Request` button is disabled.
- [ ] **Single-unit item**: `Digital Oscilloscope` shows `1 / 2` available.
- [ ] **Combined filters**: Searching `"sensor"` + Category `"Sensors"` + `"Available only"` checked filters accurately; searching `"zzzz"` displays `"No items found"`.
- [ ] **Preselection**: Clicking `Request` on an in-stock item (e.g., `Arduino Uno R3`) switches to the Request view with that item preselected.

## 2. Borrow Request Form Validation
- [ ] **Name validation**: Blank name, single-letter name (`"A"`), and name with digits/symbols (`"Aarav 123"`) are rejected with field-specific inline errors and a toast.
- [ ] **Roll number validation**: Blank, `< 3` chars (`"AB"`), `> 15` chars, or invalid symbols (`"CS@23"`) are rejected; lowercase input like `"cs23-042"` is normalized to `"CS23-042"`.
- [ ] **Out-of-stock block in JS**: Selecting `Raspberry Pi 4 Model B` in the dropdown and submitting is blocked with an inline error (`"Raspberry Pi 4 Model B is currently Out of Stock."`).
- [ ] **Quantity 0 / decimal / 3 rejected**: Submitting quantity `0`, `1.5`, or `3` is rejected (`"Maximum 2 units allowed per request."` for 3).
- [ ] **Quantity above stock rejected**: Selecting `Digital Oscilloscope` (1 available) with quantity `2` is rejected (`"Only 1 unit(s) available..."`).
- [ ] **Past borrow date rejected**: Setting borrow date before `Today` (verified both via `min` attribute and manual entry) is rejected.
- [ ] **Return date rules**:
  - Return date before borrow date is rejected.
  - Return date equal to borrow date (0 days) is accepted.
  - Return date 7 days after borrow date is accepted.
  - Return date **8 days** after borrow date is rejected.
- [ ] **Successful submission**: Valid submission generates `LK-0001`, shows success banner + toast, resets the form, and leaves item stock unchanged while `Pending`.
- [ ] **Duplicate active item block**: Submitting a second request with the same roll number (`CS23-042`) for the same item while the first is `Pending` or `Approved` is blocked.
- [ ] **3-active-request limit**: Creating 3 active requests (`Pending` or `Approved`, including `Overdue`) for `CS23-042` succeeds; attempting a 4th active request for `CS23-042` is blocked. (Rejected/Cancelled/Returned requests do not count toward the 3-request limit.)

## 3. My Requests (Student View)
- [ ] **Roll number lookup & persistence**: Entering `cs23-042` normalizes to `CS23-042`, lists newest requests first, and persists after page refresh.
- [ ] **Empty state**: Looking up a roll number with no requests (e.g., `ZZ99-999`) shows an empty state.
- [ ] **Cancel Pending request**: Clicking `Cancel` on a `Pending` request prompts for confirmation; confirming sets status to `Cancelled`.
- [ ] **Cancel non-Pending blocked**: `Approved`, `Returned`, `Rejected`, and `Cancelled` rows have no `Cancel` button; calling cancel logic directly for a non-Pending request is blocked.

## 4. Lab Desk (Staff View)
- [ ] **Filters & Search**: Status dropdown (`All`, `Pending`, `Approved`, `Overdue`, `Returned`, `Rejected`, `Cancelled`) and search (by `LK-0001`, roll number, or student name) work together.
- [ ] **Approve & Stock reduction**: Approving a `Pending` request sets status to `Approved` and reduces `availableUnits` immediately across Equipment, Request dropdown, and Lab Desk.
- [ ] **Reject**: Rejecting a `Pending` request sets status to `Rejected` and leaves `availableUnits` unchanged.
- [ ] **Approval blocked when stock insufficient**: Create two `Pending` requests from two students (e.g., `CS23-001` and `CS23-002`) each for 1 unit of `Digital Oscilloscope` (1 available). Approve the first (stock drops to 0). Attempt to approve the second — approval is blocked with an error toast and the request stays `Pending`.
- [ ] **Double-action prevention**: Attempting to re-approve, re-reject, or re-return an already processed request is blocked.
- [ ] **Return restores stock**: Clicking `Mark Returned` on an `Approved` request sets status to `Returned` and increases `availableUnits` (never exceeding `totalUnits`).

## 5. Overdue, Fine & Today's Date Override
- [ ] **Overdue detection & live fine**: With an `Approved` request whose `returnDate` is e.g. `2026-12-16`, click the `Today` pill in the header and set Simulate Today's Date to `2026-12-19` (3 days late). Verify:
  - Header shows `2026-12-19` with `Override` badge.
  - Both **My Requests** and **Lab Desk** show the `Overdue (3 days)` badge and live fine `Rs. 30`.
  - Lab Desk status filter `Overdue` includes the request, and dashboard `Overdue Requests` increments.
- [ ] **Fine frozen after return**: Click `Mark Returned` while Today is `2026-12-19`. Verify status becomes `Returned`, `returnedOn` is `2026-12-19`, and `finalFine` is `Rs. 30`.
- [ ] **Frozen fine does not change**: Advance Simulate Today's Date to `2026-12-25` (or reset to real date). Verify the returned request STILL shows `Rs. 30` and never recalculates.

## 6. Persistence, Recovery & Optional Features
- [ ] **Refresh persistence**: Refresh the page (`Cmd+R` / `F5`) and verify items, requests, `LK-XXXX` counter, Today override, last roll number, and dark mode preference are preserved.
- [ ] **Corrupted storage recovery**: In DevTools Console, corrupt `localStorage.setItem('labkit_items', '{bad json')` and reload; verify the app recovers gracefully with seed data without crashing.
- [ ] **Reset demo data**: Click `Reset demo data`, confirm, and verify seed items are restored, requests are cleared, and simulated date is reset.
- [ ] **CSV Export**: Click `Export CSV` in Lab Desk and verify the downloaded `.csv` contains all requests and fine values.
- [ ] **Responsive layout**: Test at `360px`, `768px`, and `1280px` widths; verify zero horizontal page scrolling and >= 40px tap targets.
