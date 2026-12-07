# S4-TST-05: Full Regression Test Across All Modules (Sprints 1–4)

## Test Objective
Confirm that all Sprint 1, Sprint 2, Sprint 3, and Sprint 4 modules continue to pass without regressions after integrating Sales, Payments, Balances, Reports, and Audit Logs.

## Environment
- Application: Hope, Inc. ERP (Node.js / Express / PostgreSQL + In-Memory Fallback)
- Command Executed: `npm test` (`node --test`)
- Tester: Cabuang, Dexlloyd

## Regression Matrix

| Sprint | Module / Suite | Test File | Result |
| :--- | :--- | :--- | :--- |
| Sprint 1 | Environment config & password hashing | `test/env.test.js`, `test/security.test.js` | Pass |
| Sprint 1 | Registration, login, session, logout | `test/auth.test.js` | Pass |
| Sprint 1 | User management, approvals, roles, rights, dashboard modules | `test/user-management.test.js` | Pass |
| Sprint 2 | Customers CRUD, search, soft delete/restore, rights | `test/customers.test.js` | Pass |
| Sprint 2 | Products CRUD, units, price history, rights | `test/products.test.js` | Pass |
| Sprint 3 | Departments & Jobs CRUD, soft delete/restore, rights | `test/departments.test.js`, `test/jobs.test.js` | Pass |
| Sprint 3 | Employees, profile timeline, job history, salary visibility | `test/employees.test.js`, `test/employee-profile.test.js`, `test/job-history.test.js` | Pass |
| Sprint 4 | Sales, line items, price-as-of-date, payments, balances, soft delete/restore | `test/sales.test.js` | Pass |
| Sprint 4 | All 7 Reports (Part 1 & Part 2) + per-report rights | `test/reports.test.js` | Pass |
| Sprint 4 | Superadmin-only Audit Log Viewer & mutation logging | `test/audit-logs.test.js` | Pass |

## Summary
- Automated Tests Executed: **15 / 15 Passing** (0 failures, 0 skipped).
- Code Comment Audit: **Clean** (0 code comments across `src/`, `public/`, and `test/`).
- Regression Verdict: **PASS**
