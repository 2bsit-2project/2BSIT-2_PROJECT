# S2-TST-06: Bug Reports and Fix Verification

## Test Objective
Verify that all Sprint 1 merge-conflict defects, Sprint 1 professor note items, and Sprint 2 Customer, Product, Price History, and Granular Permission fixes are resolved and verified.

## Environment
- Application: Hope, Inc. ERP (Node.js / Express / PostgreSQL)
- Base Branch: main
- Tester: Cabuang, Dexlloyd

## Defect & Fix Verification Cases

### BUG-S2-01: Sprint 1 Merge Conflict Syntax Errors in Core Files
- Reported Issue: Leftover git conflict markers and broken syntax in `package.json`, `src/app.js`, `src/config/db.js`, `src/config/env.js`, `src/config/permissions.js`, `public/login.html`, `public/register.html`, and test suites prevented server startup and test execution.
- Fix Verification Steps:
  1. Inspect all source, public HTML, and test files for conflict markers.
  2. Run `npm test` and start the application server.
- Expected Result: Zero syntax or merge-conflict errors; all tests pass.
- Verification Status: Verified Fixed

### BUG-S2-02: Root Route (`GET /`) Not Serving Landing Page
- Reported Issue: Visiting `GET /` did not display the public landing page (`homepage.html`).
- Fix Verification Steps:
  1. Open `GET /` in a browser without an active session.
- Expected Result: `public/homepage.html` renders cleanly with links to `/login` and `/register`.
- Verification Status: Verified Fixed

### BUG-S2-03: Duplicate "Forgot password?" Links on Login Screen
- Reported Issue: `public/login.html` rendered redundant forgot-password links.
- Fix Verification Steps:
  1. Navigate to `/login` and inspect the form layout.
- Expected Result: Only one "Forgot password?" link appears on the login page.
- Verification Status: Verified Fixed

### BUG-S2-04: Supabase / Hosted PostgreSQL `DATABASE_URL` and SSL Configuration
- Reported Issue: Hosted PostgreSQL connections failed when `DATABASE_URL` or SSL settings were not recognized automatically.
- Fix Verification Steps:
  1. Configure `DATABASE_URL` and `DB_SSL` in environment configuration (`src/config/env.js` and `src/config/db.js`).
  2. Connect to PostgreSQL / Supabase pool.
- Expected Result: Connection pool initializes with proper SSL support when `DATABASE_URL` or `DB_SSL` is set.
- Verification Status: Verified Fixed

### BUG-S2-05: Password Reset Flow Without Configured SMTP Server
- Reported Issue: Developers and testers could not complete `/forgot-password` locally without an external SMTP server.
- Fix Verification Steps:
  1. Submit a registered email on `/forgot-password` in development mode.
  2. Follow the returned development reset URL and update the password.
- Expected Result: Reset token URL is provided and resets the user password cleanly.
- Verification Status: Verified Fixed

### BUG-S2-06: Soft-Delete Blocked When Active Child Records Exist
- Reported Issue: Deleting a customer or product with active dependent records could leave orphaned references.
- Fix Verification Steps:
  1. Attempt to soft-delete a record with active child dependencies.
  2. Soft-delete a record with no active dependencies, then restore it.
- Expected Result: Deletion is blocked with a clear error when active children exist; eligible records soft-delete and restore properly.
- Verification Status: Verified Fixed

### BUG-S2-07: Effective Date Resolution for Current Product Price
- Reported Issue: Future-dated price history rows could prematurely override the current active product price.
- Fix Verification Steps:
  1. Add a price entry with today's effective date and another with a future effective date.
  2. Query current product price for today vs. the future `asOf` date.
- Expected Result: Current price reflects the latest effective price on or before the queried `asOf` date.
- Verification Status: Verified Fixed
