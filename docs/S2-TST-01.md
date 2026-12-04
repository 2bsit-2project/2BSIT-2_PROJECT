# S2-TST-01: Test Cases for Customer Module

## Test Objective
Verify that the Customer module (`S2-DEV-01`, `S2-DEV-02`, `S2-DEV-03`) supports listing, search, payment-term and status filtering, create, edit, soft delete/restore, validation, and role-based permission checks.

## Environment
- Application: Hope, Inc. ERP (Node.js / Express / PostgreSQL + In-Memory Fallback)
- Base Branch: main
- Tester: Cabuang, Dexlloyd

## Customer Module Test Cases

### TC-CUST-01: Customer List and Default Seed Data
- Precondition: Logged in as Admin or Superadmin with `customers.view`.
- Steps:
  1. Navigate to `/customers` and call `GET /api/customers`.
- Expected Result: Seeded Hope, Inc. customers (`C0001`–`C0005`) load with `Active` status and valid payment terms.
- Status: Pass

### TC-CUST-02: Search, Payment Terms, and Status Filters
- Precondition: On `/customers`.
- Steps:
  1. Search by customer code and customer name.
  2. Filter by payment terms (`COD`, `30D`, `45D`) and status (`Active`, `Inactive`, `All`).
- Expected Result: Only matching customer records are returned.
- Status: Pass

### TC-CUST-03: Create and Edit Customer
- Precondition: User has `customers.create` and `customers.edit`.
- Steps:
  1. Create a new customer via `POST /api/customers` and attempt a duplicate code.
  2. Edit the customer name, address, and payment terms via `PUT /api/customers/:custno`.
- Expected Result: Valid create returns HTTP 201, duplicate returns HTTP 409, edit returns HTTP 200.
- Status: Pass

### TC-CUST-04: Soft Delete, Restore, and Permission Enforcement
- Precondition: User has `customers.delete`; view-only Admin has only `customers.view`.
- Steps:
  1. Soft-delete a customer (`DELETE /api/customers/:custno`) and restore it (`PATCH /api/customers/:custno/restore`).
  2. Attempt write actions as a view-only Admin or regular user.
- Expected Result: Status transitions cleanly between `Active` and `Inactive`; unauthorized requests return HTTP 403.
- Status: Pass
