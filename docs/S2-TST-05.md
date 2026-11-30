# S2-TST-05: Regression Test of Sprint 1

## Test Objective
Verify that all Sprint 1 modules (Landing Page, Registration, Login, Forgot/Reset Password, Dashboard, User Management, Roles & Rights, and Automated Test Suite) continue to function properly after Sprint 2 Customer, Product, and Price History changes are integrated.

## Environment
- Application: Hope, Inc. ERP (Node.js / Express / PostgreSQL)
- Base Branch: main
- Tester: Cabuang, Dexlloyd

## Test Cases

### TC-REG-01: Landing Page and Navigation
- Precondition: User is not logged in.
- Steps:
  1. Navigate to `GET /`.
  2. Verify the landing page (`homepage.html`) loads without errors.
  3. Click the Login and Register navigation links.
- Expected Result: Landing page renders cleanly with working navigation to `/login` and `/register`.
- Status: Pass

### TC-REG-02: User Registration Validation and Creation
- Precondition: User is on `/register`.
- Steps:
  1. Submit the form with an invalid email or weak password.
  2. Submit valid registration details (Name, Email, Password, Confirm Password).
- Expected Result: Invalid inputs show validation errors; valid registration creates the account and redirects to login.
- Status: Pass

### TC-REG-03: User Login and Dashboard Redirect
- Precondition: Registered and active user account exists.
- Steps:
  1. Navigate to `/login`.
  2. Verify only one "Forgot password?" link is shown.
  3. Enter invalid credentials and submit.
  4. Enter valid credentials and submit.
- Expected Result: Invalid login returns an error message; valid login establishes a session and redirects automatically to `/dashboard`.
- Status: Pass

### TC-REG-04: Forgot Password and Password Reset Flow
- Precondition: Active user account exists.
- Steps:
  1. Navigate to `/forgot-password` and submit the registered email.
  2. Open the generated reset link (including dev mode reset URL when SMTP is unconfigured).
  3. Set a new password and submit.
  4. Log in using the new password.
- Expected Result: Password updates securely and login succeeds with the new password while the old password is rejected.
- Status: Pass

### TC-REG-05: User Management (Admin & Superadmin)
- Precondition: Logged in as Admin or Superadmin.
- Steps:
  1. Open `/admin-users` or `/superadmin-users`.
  2. View the user list, create/update a user, toggle active/inactive status, and test search/filtering.
- Expected Result: User records update accurately and inactive users cannot log in.
- Status: Pass

### TC-REG-06: Role and Permission Enforcement
- Precondition: Standard user without admin rights is logged in.
- Steps:
  1. Attempt to access `/admin-users` or `/api/users` endpoints directly.
  2. Verify role-based permission checks on Sprint 1 endpoints alongside new Sprint 2 rights (`customers.*`, `products.*`, `prices.*`).
- Expected Result: Unauthorized requests are blocked with HTTP 403; existing Sprint 1 role permissions remain intact.
- Status: Pass

### TC-REG-07: Logout and Session Invalidation
- Precondition: User is logged in on `/dashboard`.
- Steps:
  1. Click Logout.
  2. Attempt to navigate back to `/dashboard` or call a protected API route.
- Expected Result: Session is cleared and protected pages redirect back to `/login`.
- Status: Pass

### TC-REG-08: Automated Test Suite Execution
- Precondition: Local environment configured with dependencies installed.
- Steps:
  1. Run `npm test` in the repository root.
- Expected Result: All automated tests in `test/auth.test.js` and `test/user-management.test.js` pass with zero failures.
- Status: Pass
