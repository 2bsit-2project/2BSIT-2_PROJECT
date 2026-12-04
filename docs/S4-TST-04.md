# S4-TST-04: End-to-End Business Workflow Test

## Test Objective
Verify the complete Hope, Inc. ERP lifecycle from new user registration through approval, role promotion, permission delegation, login, sales entry, payment recording, reporting, and superadmin audit logging.

## Environment
- Application: Hope, Inc. ERP (Node.js / Express / PostgreSQL + In-Memory Fallback)
- Base Branch: main (tested against S4-DEV-08)
- Tester: Cabuang, Dexlloyd

## End-to-End Scenario Steps

### E2E-01: Register, Approve, Promote, and Assign Rights
1. Register a new account via `POST /api/users` → returns HTTP 201 with `status: "pending"`.
2. Log in as Superadmin and approve the account via `PATCH /api/superadmin/users/:id/approve` → HTTP 200 (`status: "active"`).
3. Promote the account to Admin via `PATCH /api/superadmin/users/:id/role` → HTTP 200 (`role: "admin"`).
4. Assign Sales, Sale Details, and selected Report rights via `PUT /api/users/:id/permissions` → HTTP 200.
- Status: Pass

### E2E-02: Login, Create Sale, Add Line Items, and Record Payment
1. Log in as the newly approved Admin via `POST /api/auth/login` → HTTP 200 with session cookie.
2. Create a new sale on `2010-08-15` for customer `C0001` and salesperson `00005` → HTTP 201 (`TR000008`).
3. Add 4 units of `MD0001` → unit price auto-fills `131.65`, `saleTotal: 526.60`.
4. Record a partial payment of `226.60` on `2010-08-20` → HTTP 201 (`OR000006`), `balance: 300.00`.
- Status: Pass

### E2E-03: Run Reports and Verify Audit Trail Isolation
1. Run `GET /api/reports/top-customers?topN=5` as the Admin → HTTP 200.
2. Attempt `GET /api/reports/employees/active` (unassigned right) → HTTP 403.
3. Attempt `GET /api/audit-logs` as the Admin → HTTP 403.
4. Query `GET /api/audit-logs?search=TR000008` as Superadmin → HTTP 200 containing the `ADD` audit entry for `TR000008`.
- Status: Pass
