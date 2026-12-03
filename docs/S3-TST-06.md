# S3-TST-06: Bug Reports and Fix Verification

## Test Objective
Document Sprint 3 defects identified during HR module testing (Departments, Jobs, Employees, Job History, Employee Profile, and Salary Visibility) and verify that each fix passes cleanly.

## Environment
- Application: Hope, Inc. ERP (Node.js / Express / PostgreSQL)
- Base Branch: main
- Tester: Cabuang, Dexlloyd

## Defect & Fix Verification Cases

### BUG-S3-01: Default Admin Permissions Missing Employee Module Rights
- Reported Issue: Newly added `employees.*` permissions were missing from `DEFAULT_ADMIN_PERMISSIONS`, causing admin dashboard module checks in `test/user-management.test.js` to fail.
- Fix Verification Steps:
  1. Inspect `DEFAULT_ADMIN_PERMISSIONS` in `src/config/permissions.js`.
  2. Run `npm test` and verify `GET /api/dashboard/modules` includes `employees` for Admin accounts.
- Expected Result: Admin accounts receive default `employees.*` permissions and all automated tests pass.
- Verification Status: Verified Fixed

### BUG-S3-02: Employee Hire Date and Separation Date Validation
- Reported Issue: Invalid date order (`hiredate < birthdate` or `sepdate < hiredate`) must be blocked before saving or deactivating employee records.
- Fix Verification Steps:
  1. Submit `POST /api/employees` with `hiredate` earlier than `birthdate`.
  2. Submit `DELETE /api/employees/:empno` with `sepdate` earlier than `hiredate`.
- Expected Result: Both requests return HTTP 400 with clear validation messages.
- Verification Status: Verified Fixed

### BUG-S3-03: Duplicate Effective Date in Employee Job History
- Reported Issue: Adding or editing a promotion/transfer with an effective date that already exists for the same employee could create conflicting job history entries.
- Fix Verification Steps:
  1. Submit two `POST /api/employees/00001/job-history` entries with the same `effdate`.
- Expected Result: Duplicate effective date is rejected with HTTP 409 (`DUPLICATE_JOB_HISTORY`).
- Verification Status: Verified Fixed

### BUG-S3-04: Salary and Job Timeline Exposure Without `job_history.view`
- Reported Issue: `/api/employees/:empno/profile` returned `timeline` and `salary` fields even when the signed-in Admin lacked `job_history.view`.
- Fix Verification Steps:
  1. Assign an Admin `['employees.view']` without `job_history.view`.
  2. Call `GET /api/employees/00001/profile` and `GET /api/employees/00001/job-history`.
- Expected Result: `/profile` returns `canViewJobHistory: false`, `currentPosition: null`, `timeline: []`, and no `"salary"` fields; `/job-history` returns HTTP 403.
- Verification Status: Verified Fixed

### BUG-S3-05: Code Comments Remaining in Test Files
- Reported Issue: Leftover inline comments remained in `test/departments.test.js` on `S3-DEV-01`.
- Fix Verification Steps:
  1. Audit `src/`, `public/`, and `test/` for code comments and run `npm test`.
- Expected Result: Zero code comments across `src/`, `public/`, and `test/`; all 10/10 automated tests pass.
- Verification Status: Verified Fixed
