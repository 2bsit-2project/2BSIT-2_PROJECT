# S3-TST-04: Salary Visibility and HR Per-Right Permission Tests

## Test Objective
Verify that job history and salary data are strictly hidden both server-side and in the UI when a user lacks `job_history.view` (`S3-DEV-08`), and verify granular per-right permission enforcement across Departments, Jobs, Employees, and Job History endpoints.

## Environment
- Application: Hope, Inc. ERP (Node.js / Express / PostgreSQL)
- Base Branch: main
- Tester: Cabuang, Dexlloyd

## Test Cases

### TC-PERM-01: Salary and Job Timeline Hidden Without `job_history.view`
- Precondition: Admin account has `employees.view` only (without `job_history.view`).
- Steps:
  1. Call `GET /api/employees/00001/profile` as that Admin.
  2. Inspect the JSON response body and open `/employees/00001` in the browser.
  3. Call `GET /api/employees/00001/job-history`.
- Expected Result: `/profile` returns HTTP 200 with `canViewJobHistory: false`, `currentPosition: null`, `timeline: []`, and zero `"salary"` fields in the JSON payload; the UI displays a restricted notice; `/job-history` returns HTTP 403.
- Status: Pass

### TC-PERM-02: Salary and Job Timeline Visible With `job_history.view`
- Precondition: Admin account is granted `employees.view` and `job_history.view`.
- Steps:
  1. Call `GET /api/employees/00001/profile` and `GET /api/employees/00001/job-history`.
  2. Open `/employees/00001`.
- Expected Result: `/profile` returns `canViewJobHistory: true`, `currentPosition` (`PR2`, `IT`, `50000`), and full `timeline`; `/job-history` returns HTTP 200; UI renders the Job Timeline and salary values.
- Status: Pass

### TC-PERM-03: Granular Per-Right Enforcement on Job History Actions
- Precondition: Admin has `employees.view` and `job_history.view` only (no create/edit/delete rights).
- Steps:
  1. Attempt `POST /api/employees/00001/job-history`.
  2. Attempt `PUT /api/employees/00001/job-history/2010-12-01`.
  3. Attempt `DELETE /api/employees/00001/job-history/2010-12-01`.
- Expected Result: All three write requests return HTTP 403; Add/Edit/Delete controls remain hidden in the UI.
- Status: Pass

### TC-PERM-04: Granular Per-Right Enforcement on Employees
- Precondition: Admin has `employees.view` only (no `employees.create`, `employees.edit`, or `employees.delete`).
- Steps:
  1. Call `GET /api/employees`.
  2. Attempt `POST /api/employees`, `PUT /api/employees/00001`, `DELETE /api/employees/00001`, and `PATCH /api/employees/00001/restore`.
- Expected Result: `GET` returns HTTP 200; all write/deactivate/restore endpoints return HTTP 403.
- Status: Pass

### TC-PERM-05: Granular Per-Right Enforcement on Departments and Jobs
- Precondition: Admin has only `departments.view` and `jobs.view`.
- Steps:
  1. Call `GET /api/departments` and `GET /api/jobs`.
  2. Attempt `POST`, `PUT`, `DELETE`, and `PATCH /restore` on both `/api/departments` and `/api/jobs`.
- Expected Result: `GET` requests return HTTP 200; all create/edit/delete/restore attempts return HTTP 403.
- Status: Pass

### TC-PERM-06: Regular User and Unauthenticated Access Restrictions
- Precondition: Unauthenticated session and approved Regular User session (`role = user`).
- Steps:
  1. Request `/departments`, `/jobs`, `/employees`, `/employees/00001`, and their `/api/*` endpoints while logged out.
  2. Repeat as an authenticated Regular User.
- Expected Result: Unauthenticated requests redirect pages to `/login` (302) and return HTTP 401 on APIs; Regular User receives HTTP 403 across all HR pages and APIs.
- Status: Pass
