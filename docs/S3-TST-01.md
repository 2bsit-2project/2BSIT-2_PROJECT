# S3-TST-01: Test Cases for Department and Job Modules

## Test Objective
Verify that the Department (`S3-DEV-01`) and Job (`S3-DEV-02`) modules support listing, search, status filtering, create, edit, soft delete/restore, validation, and role-based permission checks.

## Environment
- Application: Hope, Inc. ERP (Node.js / Express / PostgreSQL)
- Base Branch: main
- Tester: Cabuang, Dexlloyd

## Department Module Test Cases

### TC-DEPT-01: Department List and Default Seed Data
- Precondition: Logged in as Superadmin or Admin with `departments.view`.
- Steps:
  1. Navigate to `/departments` and call `GET /api/departments`.
- Expected Result: All 8 default Hope, Inc. departments (`ACT`, `BR1`, `BR2`, `EXC`, `HRD`, `IT`, `PAY`, `WHS`) display with `Active` status.
- Status: Pass

### TC-DEPT-02: Department Search and Status Filter
- Precondition: On `/departments`.
- Steps:
  1. Search by code (`IT`) and by name (`Human`).
  2. Switch status filter between `Active`, `Inactive`, and `All`.
  3. Call `GET /api/departments?status=invalid`.
- Expected Result: Matching departments display accurately; invalid status returns HTTP 400.
- Status: Pass

### TC-DEPT-03: Create and Edit Department
- Precondition: User has `departments.create` and `departments.edit`.
- Steps:
  1. Create a department with explicit code (`MKT`, `Marketing`) and one with blank code (auto-generated).
  2. Attempt to create a duplicate department code (`MKT`).
  3. Edit `MKT` name to `Marketing and Sales`.
- Expected Result: Valid create returns HTTP 201, duplicate returns HTTP 409, edit updates record with HTTP 200.
- Status: Pass

### TC-DEPT-04: Department Soft Delete and Restore
- Precondition: User has `departments.delete`.
- Steps:
  1. Deactivate `MKT` (`DELETE /api/departments/MKT`).
  2. Filter by `Inactive` to verify `MKT` appears.
  3. Restore `MKT` (`PATCH /api/departments/MKT/restore`).
- Expected Result: Status transitions cleanly between `Active` and `Inactive`.
- Status: Pass

## Job Module Test Cases

### TC-JOB-01: Job List and Default Seed Data
- Precondition: Logged in as Superadmin or Admin with `jobs.view`.
- Steps:
  1. Navigate to `/jobs` and call `GET /api/jobs`.
- Expected Result: All 14 default Hope, Inc. jobs (`PRES` through `HRS`) display with `Active` status.
- Status: Pass

### TC-JOB-02: Job Search and Status Filter
- Precondition: On `/jobs`.
- Steps:
  1. Search for `programmer` and verify `PR1` and `PR2` match.
  2. Filter by `Active`, `Inactive`, and `All`.
- Expected Result: Filtered results match accurately; invalid status filter returns HTTP 400.
- Status: Pass

### TC-JOB-03: Create, Edit, Soft Delete, and Restore Job
- Precondition: User has `jobs.create`, `jobs.edit`, and `jobs.delete`.
- Steps:
  1. Create job `QA1` (`QA Engineer`) and an auto-coded job (`J01`).
  2. Attempt duplicate code `QA1` and invalid code longer than 4 characters.
  3. Edit `QA1` description to `Senior QA Engineer`.
  4. Deactivate `QA1`, verify under `Inactive`, then restore `QA1`.
- Expected Result: Create returns 201, duplicate returns 409, invalid input returns 400, edit/deactivate/restore return 200.
- Status: Pass

### TC-HR-01: Department and Job Permission Checks
- Precondition: Regular user and view-only Admin accounts exist.
- Steps:
  1. Access `/departments`, `/api/departments`, `/jobs`, and `/api/jobs` as a regular user.
  2. Attempt `POST`, `PUT`, `DELETE`, and `PATCH /restore` as an Admin with only `.view` rights.
- Expected Result: Regular user receives HTTP 403 on pages and APIs; view-only Admin can list (HTTP 200) but receives HTTP 403 on write actions.
- Status: Pass
