# LabKit — Lab Equipment Borrowing Web App

**LabKit** is a zero-dependency, static single-page web application for managing university/college electronics & robotics lab equipment borrowing. Built with plain HTML, CSS, and JavaScript using `localStorage` for client-side persistence.

## How to Run Locally

No build tools, package managers, or backend server are required:

1. Download or clone this repository.
2. Open [`index.html`](index.html) directly in any modern web browser (double-click it, or use `open index.html`).
3. Alternatively, serve the folder with any static server (e.g., `python3 -m http.server 8080`) and visit `http://localhost:8080`.

## Project Structure

- `index.html` — Single-page shell, responsive navigation (top bar on desktop, bottom tab bar on mobile), Today's date override bar, 4 views, toasts, and confirmation modal.
- `style.css` — Responsive CSS with light/dark theme variables, status badge styles, card/table layouts, and 44px+ tap targets.
- `storage.js` — Seeded inventory (14 items across 5 categories), `localStorage` persistence with corrupted-storage fallback, UTC-safe `YYYY-MM-DD` date math (`getToday()`), and CSV export.
- `validation.js` — Request form validation rules, active-request limits, duplicate-item guard, overdue/fine calculation, and state-transition guards.
- `ui.js` — DOM rendering for Equipment, Request Form, My Requests, Lab Desk (including summary metrics), inline errors, toasts, and confirmation modal.
- `app.js` — View switching, event handling, and state coordination.
- `TESTING.md` — Manual test checklist covering every functional and validation rule.

## Features Completed

- [x] **Equipment List**: 14 seeded items across 5 categories (`Microcontrollers`, `Sensors`, `Instruments`, `Tools`, `Components`), including an Out-of-Stock item (`Raspberry Pi 4 Model B`, 0 units) and a single-unit item (`Digital Oscilloscope`, 1 unit). Live search, category filter, "Available only" filter, empty state, and prefilled Request button.
- [x] **Borrow Request Form**: Full client-side validation for name, normalized uppercase roll number, item/stock check, quantity (1–2 and within available stock), borrow date (`>= today`), return date (`0–7` days after borrow date), max 3 active requests per student, and duplicate active item prevention. Generates sequential `LK-0001` IDs without reducing stock until approved.
- [x] **My Requests**: Roll number lookup remembered in `localStorage`, newest-first list, status & overdue badges, live/frozen fine display, and Cancel action (restricted to `Pending` requests with confirmation and JS guard).
- [x] **Lab Desk (Staff View)**: Status filters (`All`, `Pending`, `Approved`, `Overdue`, `Returned`, `Rejected`, `Cancelled`), live search by ID/roll/name, Approve (with live stock re-check), Reject, Mark Returned (restores stock up to `totalUnits` and freezes `finalFine`), and double-action prevention.
- [x] **Overdue & Fine Engine**: Computed `Overdue` display state (`today > returnDate` on `Approved` requests), live `Rs. 10/day` fine, frozen `finalFine` upon return, `Today's date` override panel (`getToday()`), and `Reset demo data` with confirmation.
- [x] **Persistence**: Automatic `localStorage` save/load for items, requests, ID counter, settings, and last roll number, with graceful fallback on empty or corrupted storage.
- [x] **Optional Enhancements**:
  - [x] Lab Desk summary dashboard (pending count, units currently issued, overdue count, most borrowed item).
  - [x] Export request history as CSV (all columns including fine).
  - [x] Dark mode toggle persisted in `localStorage`.

## AI Tools Used

- **Antigravity** using **Gemini 4 Hydrogen**.

## Known Issues & Limitations

- Data is stored in the browser's `localStorage`, so data is local to the current browser profile and does not sync across devices or users.
- Lab Desk has no authentication/login screen by design for assessment and demo convenience.
- Opening via `file://` uses classic `<script defer>` files instead of ES modules so browsers do not block local script loading.

## Deployment

### Netlify (Drag & Drop or Git)
1. **Drag & Drop**: Go to [app.netlify.com/drop](https://app.netlify.com/drop) and drag the project folder containing `index.html`, `style.css`, and the `.js` files onto the drop zone.
2. **Git**: Connect your repository in Netlify, leave **Build command** blank, and set **Publish directory** to `.`.

### GitHub Pages
1. Push the project files to a GitHub repository (e.g. `main` branch, root directory).
2. In the repository, go to **Settings → Pages**.
3. Under **Build and deployment**, select **Deploy from a branch**, choose `main` and `/ (root)`, then click **Save**.
4. Your site will be live at `https://<username>.github.io/<repo-name>/`.
