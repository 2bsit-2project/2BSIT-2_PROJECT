# S3-TST-03: Job History Tests (Effective Date and Salary)

## Test Objective
Verify Job History listing, adding promotions and transfers, editing and deleting entries, duplicate effective date prevention, non-negative salary validation (`S3-DEV-06`), and chronological job timeline display on the Employee Profile (`S3-DEV-07`).

## Environment
- Application: Hope, Inc. ERP (Node.js / Express / PostgreSQL)
- Base Branch: main
- Tester: Cabuang, Dexlloyd

## Test Cases

### TC-JH-01: View Seeded Job History Ordered by Effective Date
- Precondition: Logged in as Superadmin or Admin with `job_history.view`.
- Steps:
  1. Open Job History for employee `00001` (`GET /api/employees/00001/job-history`).
  2. Check the returned entries and sort order.
- Expected Result: Returns 2 seeded entries sorted newest effective date first (`2010-12-01` `PR2` `IT` `50000`, then `2010-05-11` `PR1` `IT` `48000`).
- Status: Pass

### TC-JH-02: Add Promotion or Transfer Entry
- Precondition: User has `job_history.create`.
- Steps:
  1. Submit `POST /api/employees/00001/job-history` with `jobcode: MGR`, `deptcode: IT`, `effdate: 2012-01-15`, `salary: 65000`.
- Expected Result: Returns HTTP 201 and the new promotion entry appears at the top of employee `00001`'s job history and profile timeline.
- Status: Pass

### TC-JH-03: Duplicate Effective Date Prevention
- Precondition: Employee `00001` already has an entry on `2012-01-15`.
- Steps:
  1. Attempt `POST /api/employees/00001/job-history` with the same `effdate: 2012-01-15` (`jobcode: VP`, `deptcode: EXC`, `salary: 80000`).
- Expected Result: Request is rejected with HTTP 409 stating a job history entry already exists for that employee and effective date.
- Status: Pass

### TC-JH-04: Salary and Input Validation
- Precondition: User has `job_history.create`.
- Steps:
  1. Submit `POST /api/employees/00001/job-history` with negative salary (`-100`).
  2. Submit with invalid effective date format (`15-01-2012`) or blank job/department code.
- Expected Result: Invalid inputs are rejected with HTTP 400 and clear validation messages.
- Status: Pass

### TC-JH-05: Edit Existing Promotion or Transfer
- Precondition: User has `job_history.edit` and entry on `2012-01-15` exists.
- Steps:
  1. Submit `PUT /api/employees/00001/job-history/2012-01-15` changing `jobcode` to `VP`, `deptcode` to `EXC`, and `salary` to `82000`.
- Expected Result: Returns HTTP 200 with updated `jobcode`, `deptcode`, and `salary`.
- Status: Pass

### TC-JH-06: Delete Job History Entry and Missing Record Handling
- Precondition: User has `job_history.delete`.
- Steps:
  1. Submit `DELETE /api/employees/00001/job-history/2012-01-15`.
  2. Attempt to delete non-existent date `2099-01-01` or query non-existent employee `99999`.
- Expected Result: Existing entry is removed with HTTP 200; non-existent entry or employee returns HTTP 404.
- Status: Pass

### TC-JH-07: Employee Profile Current Position and Job Timeline
- Precondition: User has `employees.view` and `job_history.view`.
- Steps:
  1. Open `/employees/00001` and call `GET /api/employees/00001/profile`.
- Expected Result: `currentPosition` reflects the latest effective entry (`PR2`, `IT`, `50000`) and the Job Timeline renders all entries in reverse chronological order with the `Current` badge on the newest entry.
- Status: Pass
