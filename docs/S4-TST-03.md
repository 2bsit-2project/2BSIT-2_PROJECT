# S4-TST-03: Report Tests (All Seven Reports, Filters, Rights, Print / Save as PDF)

## Test Objective
Verify all 7 Hope, Inc. ERP reports (`S4-DEV-04`, `S4-DEV-05`), date-range and Top N filters, per-report permission enforcement, and Print / Save as PDF support.

## Environment
- Application: Hope, Inc. ERP (Node.js / Express / PostgreSQL + In-Memory Fallback)
- Base Branch: main (tested against S4-DEV-08)
- Tester: Cabuang, Dexlloyd

## Report Test Cases

### TC-RPT-01: Part 1 Operational Reports (4 Reports)
- Precondition: Logged in with all `reports.*` permissions.
- Steps:
  1. Call `GET /api/reports/products` (Product Master List).
  2. Call `GET /api/reports/employees/active` (Active Employees).
  3. Call `GET /api/reports/employees/all` (All Employees).
  4. Call `GET /api/reports/employees/job-history` and `?empno=00005` (Employee Job History).
- Expected Result: All 4 endpoints return HTTP 200 with accurate rows and timestamps; Active Employees includes only `Active` status rows.
- Status: Pass

### TC-RPT-02: Part 2 Top-N Ranking Reports (3 Reports) with Date Range
- Precondition: Active sales exist across June–July 2010.
- Steps:
  1. Call `GET /api/reports/top-customers?startDate=2010-06-01&endDate=2010-07-31&topN=3`.
  2. Call `GET /api/reports/top-products?topN=5`.
  3. Call `GET /api/reports/top-sales?startDate=2010-07-01&endDate=2010-07-31&topN=2`.
- Expected Result: Each report returns at most `topN` rows sorted descending by total sales/revenue within the requested date window.
- Status: Pass

### TC-RPT-03: Per-Report Rights Enforcement
- Precondition: Admin assigned only `['reports.products', 'reports.top_sales']`.
- Steps:
  1. Call `GET /api/reports/products` and `GET /api/reports/top-sales`.
  2. Call `GET /api/reports/employees/active` and `GET /api/reports/top-customers`.
- Expected Result: Permitted reports return HTTP 200; unpermitted reports return HTTP 403 and their tabs remain hidden on `/reports`.
- Status: Pass

### TC-RPT-04: Print / Save as PDF Support
- Precondition: Open `/reports` as an authorized Admin or Superadmin.
- Steps:
  1. Verify the `Print / Save as PDF` button triggers `window.print()`.
  2. Inspect `@media print` CSS rules in `public/reports.html`.
- Expected Result: Sidebar, report tabs, filter inputs, and action buttons are hidden in print output, leaving a clean printable/PDF report header and table.
- Status: Pass
