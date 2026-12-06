# S4-TST-01: Test Cases for Sales Transaction and Price-as-of-Date

## Test Objective
Verify that the Sales module (`S4-DEV-01`, `S4-DEV-02`, `S4-DEV-07`) supports listing, search, auto-numbered transaction headers, line-item CRUD, historical unit-price lookup as of `salesdate`, soft delete/restore, and granular permission enforcement.

## Environment
- Application: Hope, Inc. ERP (Node.js / Express / PostgreSQL + In-Memory Fallback)
- Base Branch: main (tested against S4-DEV-08)
- Tester: Cabuang, Dexlloyd

## Sales Header & Line Item Test Cases

### TC-SALE-01: Sales List, Default Seed Data, and Search
- Precondition: Logged in as Admin or Superadmin with `sales.view`.
- Steps:
  1. Navigate to `/sales` and call `GET /api/sales`.
  2. Filter by `?search=TR000001` and switch status filter across `Active`, `Deleted`, and `All`.
- Expected Result: All 7 seeded Hope, Inc. sales (`TR000001`–`TR000007`) load with customer and salesperson names; search returns matching rows.
- Status: Pass

### TC-SALE-02: Auto-Numbered New Sale Header
- Precondition: User has `sales.create`.
- Steps:
  1. Call `GET /api/sales/next-number`.
  2. Submit `POST /api/sales` with valid `salesdate`, `custno` (`C0001`), and `empno` (`00005`).
  3. Submit `POST /api/sales` with an unknown `custno` (`NOPE`).
- Expected Result: Auto-generated number matches `TR00000X`; valid create returns HTTP 201 with `status: "Active"`; invalid customer returns HTTP 400.
- Status: Pass

### TC-SALE-03: Auto-Fill Unit Price from Price History as of Sales Date
- Precondition: Product `MD0001` has price `119.68` effective `2010-05-15` and `131.65` effective `2010-08-01`.
- Steps:
  1. Call `GET /api/products/MD0001/price-as-of?date=2010-06-27`.
  2. Call `GET /api/products/MD0001/price-as-of?date=2010-08-15`.
  3. Inspect seeded `TR000001` (`2010-06-27`) details via `GET /api/sales/TR000001/details`.
- Expected Result: June lookup returns `119.68`; August lookup returns `131.65`; `TR000001` total equals `3284.70`.
- Status: Pass

### TC-SALE-04: Sale Details Add, Edit, and Delete
- Precondition: Active sale created on `2010-08-15`; user has `sales_details.create`, `edit`, `delete`.
- Steps:
  1. Add `MD0001` with quantity `2` (`POST /api/sales/:transno/details`).
  2. Update quantity to `3` (`PATCH /api/sales/:transno/details/MD0001`).
  3. Delete `MD0001` (`DELETE /api/sales/:transno/details/MD0001`).
- Expected Result: Unit price auto-fills `131.65`; line amount updates from `263.30` to `394.95`, then sale total returns to `0`.
- Status: Pass

### TC-SALE-05: Soft Delete, Restore, Stamp, and Rights Enforcement
- Precondition: User has `sales.delete`; view-only Admin has only `sales.view`.
- Steps:
  1. Soft-delete an active sale (`DELETE /api/sales/:transno`) and attempt to add a line item while deleted.
  2. Restore the sale (`PATCH /api/sales/:transno/restore`).
  3. Attempt write actions and `/details` endpoints as a `sales.view`-only Admin.
- Expected Result: Soft delete sets `status: "Deleted"` with updated `stamp` and blocks line-item edits (HTTP 400); restore returns `status: "Active"`; unauthorized actions return HTTP 403.
- Status: Pass
