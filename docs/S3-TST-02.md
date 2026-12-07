# S3-TST-02: Test Cases for Employee Module

## Test Objective
Verify Employee Directory listing, search and gender/status filtering (`S3-DEV-03`), Employee create and edit form with validation (`S3-DEV-04`), Employee soft delete/restore with separation date (`S3-DEV-05`), and Employee profile view (`S3-DEV-07`).

## Environment
- Application: Hope, Inc. ERP (Node.js / Express / PostgreSQL)
- Base Branch: main
- Tester: Cabuang, Dexlloyd

## Test Cases

### TC-EMP-01: Employee Directory Default Active List
- Precondition: Logged in as Superadmin or Admin with `employees.view`.
- Steps:
  1. Navigate to `/employees` and call `GET /api/employees`.
  2. Switch status filter to `Inactive` and then `All`.
- Expected Result: Default list shows 27 Active Hope, Inc. employees; `Inactive` shows 5 separated employees with `sepdate`; `All` shows all 32 employees.
- Status: Pass

### TC-EMP-02: Employee Search and Gender Filter
- Precondition: On `/employees`.
- Steps:
  1. Search for `Smith` (`GET /api/employees?search=Smith`).
  2. Combine search with Gender = `F` (`GET /api/employees?search=Smith&gender=F`).
  3. Call `GET /api/employees?gender=X` and `GET /api/employees?status=invalid`.
- Expected Result: `Smith` returns 2 records (`00001` John, `00003` Jane); combining `gender=F` returns only `00003` Jane; invalid filter parameters return HTTP 400.
- Status: Pass

### TC-EMP-03: Create Employee (Explicit and Auto-Generated Emp No)
- Precondition: User has `employees.create`.
- Steps:
  1. Submit a new employee with explicit `empno` `00070` (`Santos, Maria`, `F`, valid `birthdate` and `hiredate`).
  2. Submit a second employee with blank `empno`.
  3. Submit duplicate `empno` `00070`.
  4. Submit invalid dates (`hiredate` earlier than `birthdate`).
- Expected Result: Explicit create returns 201 (`00070`), blank `empno` auto-generates `00071` (201), duplicate returns 409, invalid date order returns 400.
- Status: Pass

### TC-EMP-04: Edit Employee Record
- Precondition: User has `employees.edit`.
- Steps:
  1. Click **Edit** on employee `00070`, update `lastname` to `Santos-Cruz` and `hiredate` to `2021-06-15`, and save (`PUT /api/employees/00070`).
  2. Attempt to edit non-existent employee `99999`.
- Expected Result: Existing employee updates with HTTP 200; non-existent employee returns HTTP 404.
- Status: Pass

### TC-EMP-05: Employee Soft Delete (Separation Date) and Restore
- Precondition: User has `employees.delete`.
- Steps:
  1. Deactivate `00070` with explicit separation date `2024-12-01` (`DELETE /api/employees/00070`).
  2. Attempt to deactivate with a separation date earlier than `hiredate`.
  3. Deactivate `00071` with blank separation date.
  4. Restore `00070` (`PATCH /api/employees/00070/restore`).
- Expected Result: Explicit deactivation sets `status = Inactive` and `sepdate = 2024-12-01`; earlier separation date returns 400; blank separation date defaults to today (`YYYY-MM-DD`); restore sets `status = Active` and clears `sepdate` to `null`.
- Status: Pass

### TC-EMP-06: Employee Profile Navigation and Permission Enforcement
- Precondition: Regular user and view-only Admin accounts exist.
- Steps:
  1. Click an employee row (`00001`) to open `/employees/00001`.
  2. Attempt to access `/employees` and `/api/employees` as a regular user.
  3. Attempt `POST`, `PUT`, `DELETE`, and `PATCH /restore` as an Admin with only `employees.view`.
- Expected Result: Authorized users view profile details cleanly; regular user gets HTTP 403; view-only Admin can list (200) but receives HTTP 403 on write operations.
- Status: Pass
