# S3-TST-05: Regression Test of Sprints 1 and 2

## Test Objective
Verify that all Sprint 1 modules (Landing Page, Registration, Login, Forgot/Reset Password, Dashboard, User Management, Roles & Rights) and Sprint 2 modules (Customers, Products, Price History, Current Price, Granular Permissions) continue to operate without regression after Sprint 3 HR changes are added.

## Environment
- Application: Hope, Inc. ERP (Node.js / Express / PostgreSQL)
- Base Branch: main
- Tester: Cabuang, Dexlloyd

## Sprint 1 Regression Test Cases

### TC-REG-S1-01: Landing Page, Registration, Login, and Logout
- Precondition: User is not logged in.
- Steps:
  1. Open `GET /`, `/register`, and `/login`.
  2. Register a new account, approve it as Superadmin, log in, verify redirect to `/dashboard`, then log out.
- Expected Result: Landing page loads cleanly, single "Forgot password?" link appears on `/login`, session establishes on login, and logout clears access to protected routes.
- Status: Pass

### TC-REG-S1-02: Password Reset Flow
- Precondition: Approved user account exists.
- Steps:
  1. Submit registered email on `/forgot-password`.
  2. Complete password reset via reset token URL and sign in with the new password.
- Expected Result: Password updates cleanly and old password is rejected.
- Status: Pass

### TC-REG-S1-03: User Management, Role Assignment, and Rights Dialog
- Precondition: Logged in as Superadmin or Admin with user management rights.
- Steps:
  1. Open `/admin/users` and `/superadmin/users`.
  2. Verify user approval, blocking/unblocking, admin role assignment, and action-level permission toggles.
- Expected Result: Existing Sprint 1 user and role management workflows remain intact alongside new Sprint 3 HR permissions.
- Status: Pass

## Sprint 2 Regression Test Cases

### TC-REG-S2-01: Customer List, Search, Filter, CRUD, and Soft Delete/Restore
- Precondition: Logged in with `customers.*` permissions.
- Steps:
  1. Open `/customers` and test search, payment term filter, status filter, create, edit, deactivate, and restore.
- Expected Result: All customer endpoints (`GET`, `POST`, `PUT`, `DELETE`, `PATCH /restore`) function cleanly with permission checks enforced.
- Status: Pass

### TC-REG-S2-02: Product List, Search, Unit Filter, CRUD, and Soft Delete/Restore
- Precondition: Logged in with `products.*` permissions.
- Steps:
  1. Open `/products` and test search, unit filter, status filter, create, edit, deactivate, and restore.
- Expected Result: Product catalog records and permission checks work without errors.
- Status: Pass

### TC-REG-S2-03: Product Price History and Current Price Resolution
- Precondition: Logged in with `prices.*` permissions.
- Steps:
  1. View, add, edit, and delete price history entries for a product.
  2. Verify current price returns the latest effective price on or before the queried `asOf` date.
- Expected Result: Price history CRUD and current price lookup remain accurate.
- Status: Pass

### TC-REG-AUTO-01: Full Automated Regression Suite
- Precondition: Node.js dependencies installed in repository root.
- Steps:
  1. Execute `npm test`.
- Expected Result: All Sprint 1, Sprint 2, and Sprint 3 automated tests pass with zero failures.
- Status: Pass
