# S4-TST-02: Payment and Balance Tests

## Test Objective
Verify payment recording (`S4-DEV-03`) with auto-numbered Official Receipts (`OR00000X`) and accurate transaction-level and customer-level balance calculations (`S4-DEV-06`).

## Environment
- Application: Hope, Inc. ERP (Node.js / Express / PostgreSQL + In-Memory Fallback)
- Base Branch: main (tested against S4-DEV-08)
- Tester: Cabuang, Dexlloyd

## Payment & Balance Test Cases

### TC-PAY-01: Seeded Payments and Paid Status Verification
- Precondition: Logged in with `sales.view`.
- Steps:
  1. Call `GET /api/sales/TR000001/payments`.
- Expected Result: Returns `OR000001` (`3284.70`), `totalPaid: 3284.70`, and `balance: 0`.
- Status: Pass

### TC-PAY-02: Record Partial Payment Against a Transaction
- Precondition: Active sale with `saleTotal: 263.30`; user has `sales.edit`.
- Steps:
  1. Submit `POST /api/sales/:transno/payments` with `paydate: "2010-08-20"` and `amount: 100`.
- Expected Result: Returns HTTP 201 with auto-numbered `OR00000X`, `totalPaid: 100`, and `balance: 163.30`.
- Status: Pass

### TC-PAY-03: Payment Validation and Deleted-Sale Protection
- Precondition: Active and Deleted sales exist.
- Steps:
  1. Submit payment with `amount: 0` or negative amount.
  2. Submit payment against a soft-deleted sale.
- Expected Result: Both requests are rejected with HTTP 400.
- Status: Pass

### TC-BAL-01: Transaction Balances View
- Precondition: Seeded sales and partial payment recorded.
- Steps:
  1. Open the `Transaction Balances` tab on `/sales` and call `GET /api/balances/transactions`.
- Expected Result: Each active transaction displays `saleTotal`, `totalPaid`, `balance`, and accurate `paymentStatus` (`Paid`, `Partial`, or `Unpaid`).
- Status: Pass

### TC-BAL-02: Customer Balances Aggregation
- Precondition: Multiple sales and payments exist for `C0001`.
- Steps:
  1. Open the `Customer Balances` tab on `/sales` and call `GET /api/balances/customers`.
- Expected Result: Each customer displays `transactionCount`, `totalSales`, `totalPaid`, and `balance === totalSales - totalPaid`, excluding soft-deleted sales.
- Status: Pass
