const test = require('node:test');
const assert = require('node:assert/strict');

process.env.ADMIN_EMAIL = `sales-admin-${Date.now()}@example.com`;
process.env.ADMIN_PASSWORD = 'sales-admin-password';

const { app } = require('../src/app');
const { ensureAdminUser, setUserPermissions } = require('../src/config/db');

async function postJson(url, body, cookie) {
  return fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(cookie ? { Cookie: cookie } : {})
    },
    body: JSON.stringify(body)
  });
}

test('sales list, search, new sale header, and line items with price lookup work end to end', async () => {
  const admin = await ensureAdminUser(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const anonList = await fetch(`${baseUrl}/api/sales`);
    assert.equal(anonList.status, 401);

    const loginRes = await postJson(`${baseUrl}/api/auth/login`, {
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD
    });
    assert.equal(loginRes.status, 200);
    const cookie = loginRes.headers.get('set-cookie').split(';', 1)[0];

    const pageRes = await fetch(`${baseUrl}/sales`, { headers: { Cookie: cookie } });
    assert.equal(pageRes.status, 200);
    assert.match(await pageRes.text(), /Sales Transactions/);

    const listRes = await fetch(`${baseUrl}/api/sales`, { headers: { Cookie: cookie } });
    assert.equal(listRes.status, 200);
    const listData = await listRes.json();
    assert.ok(listData.sales.length >= 7);

    const searchRes = await fetch(`${baseUrl}/api/sales?search=TR000001`, { headers: { Cookie: cookie } });
    assert.equal(searchRes.status, 200);
    assert.equal((await searchRes.json()).sales.length, 1);

    const seededDetailsRes = await fetch(`${baseUrl}/api/sales/TR000001/details`, { headers: { Cookie: cookie } });
    assert.equal(seededDetailsRes.status, 200);
    const seededDetails = await seededDetailsRes.json();
    assert.equal(seededDetails.saleTotal, 3284.7);

    const priceJune = await fetch(`${baseUrl}/api/products/MD0001/price-as-of?date=2010-06-27`, { headers: { Cookie: cookie } });
    assert.equal(priceJune.status, 200);
    assert.equal((await priceJune.json()).price.unitprice, 119.68);

    const priceAug = await fetch(`${baseUrl}/api/products/MD0001/price-as-of?date=2010-08-15`, { headers: { Cookie: cookie } });
    assert.equal(priceAug.status, 200);
    assert.equal((await priceAug.json()).price.unitprice, 131.65);

    const nextRes = await fetch(`${baseUrl}/api/sales/next-number`, { headers: { Cookie: cookie } });
    const nextNumber = (await nextRes.json()).transno;
    assert.match(nextNumber, /^TR\d{6}$/);

    const createRes = await postJson(`${baseUrl}/api/sales`, {
      salesdate: '2010-08-15',
      custno: 'C0001',
      empno: '00005'
    }, cookie);
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()).sale;
    assert.equal(created.transno, nextNumber);

    const addLineRes = await postJson(`${baseUrl}/api/sales/${created.transno}/details`, {
      prodcode: 'MD0001',
      quantity: 2
    }, cookie);
    assert.equal(addLineRes.status, 201);
    const addedLine = await addLineRes.json();
    assert.equal(addedLine.detail.unitprice, 131.65);
    assert.equal(addedLine.detail.lineAmount, 263.3);
    assert.equal(addedLine.saleTotal, 263.3);

    const editLineRes = await fetch(`${baseUrl}/api/sales/${created.transno}/details/MD0001`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ quantity: 3 })
    });
    assert.equal(editLineRes.status, 200);
    const editedLine = await editLineRes.json();
    assert.equal(editedLine.detail.quantity, 3);
    assert.equal(editedLine.saleTotal, 394.95);

    const delLineRes = await fetch(`${baseUrl}/api/sales/${created.transno}/details/MD0001`, {
      method: 'DELETE',
      headers: { Cookie: cookie }
    });
    assert.equal(delLineRes.status, 200);
    assert.equal((await delLineRes.json()).saleTotal, 0);

    const addLineAgain = await postJson(`${baseUrl}/api/sales/${created.transno}/details`, {
      prodcode: 'MD0001',
      quantity: 2
    }, cookie);
    assert.equal(addLineAgain.status, 201);

    const seededPayRes = await fetch(`${baseUrl}/api/sales/TR000001/payments`, { headers: { Cookie: cookie } });
    assert.equal(seededPayRes.status, 200);
    const seededPay = await seededPayRes.json();
    assert.equal(seededPay.payments.length, 1);
    assert.equal(seededPay.totalPaid, 3284.7);
    assert.equal(seededPay.balance, 0);

    const payRes = await postJson(`${baseUrl}/api/sales/${created.transno}/payments`, {
      paydate: '2010-08-20',
      amount: 100
    }, cookie);
    assert.equal(payRes.status, 201);
    const payData = await payRes.json();
    assert.match(payData.payment.orno, /^OR\d{6}$/);
    assert.equal(payData.payment.amount, 100);
    assert.equal(payData.totalPaid, 100);
    assert.equal(payData.balance, 163.3);

    const txBalRes = await fetch(`${baseUrl}/api/balances/transactions`, { headers: { Cookie: cookie } });
    assert.equal(txBalRes.status, 200);
    const txBal = (await txBalRes.json()).transactions;
    const createdTxBal = txBal.find((t) => t.transno === created.transno);
    assert.ok(createdTxBal);
    assert.equal(createdTxBal.saleTotal, 263.3);
    assert.equal(createdTxBal.totalPaid, 100);
    assert.equal(createdTxBal.balance, 163.3);
    assert.equal(createdTxBal.paymentStatus, 'Partial');

    const custBalRes = await fetch(`${baseUrl}/api/balances/customers`, { headers: { Cookie: cookie } });
    assert.equal(custBalRes.status, 200);
    const custBal = (await custBalRes.json()).customers;
    const c1 = custBal.find((c) => c.custno === 'C0001');
    assert.ok(c1);
    assert.ok(c1.totalSales > 0);
    assert.equal(c1.balance, Math.round((c1.totalSales - c1.totalPaid) * 100) / 100);

    const softDelRes = await fetch(`${baseUrl}/api/sales/${created.transno}`, {
      method: 'DELETE',
      headers: { Cookie: cookie }
    });
    assert.equal(softDelRes.status, 200);
    const softDeleted = (await softDelRes.json()).sale;
    assert.equal(softDeleted.status, 'Deleted');
    assert.ok(softDeleted.stamp);

    const blockedDetailOnDeleted = await postJson(`${baseUrl}/api/sales/${created.transno}/details`, {
      prodcode: 'AK0001',
      quantity: 1
    }, cookie);
    assert.equal(blockedDetailOnDeleted.status, 400);

    const restoreRes = await fetch(`${baseUrl}/api/sales/${created.transno}/restore`, {
      method: 'PATCH',
      headers: { Cookie: cookie }
    });
    assert.equal(restoreRes.status, 200);
    const restored = (await restoreRes.json()).sale;
    assert.equal(restored.status, 'Active');
    assert.ok(restored.stamp);

    await setUserPermissions(admin.id, ['sales.view']);
    const deniedCreateSale = await postJson(`${baseUrl}/api/sales`, {
      salesdate: '2010-08-20',
      custno: 'C0001',
      empno: '00005'
    }, cookie);
    assert.equal(deniedCreateSale.status, 403);
    const deniedDeleteSale = await fetch(`${baseUrl}/api/sales/${created.transno}`, {
      method: 'DELETE',
      headers: { Cookie: cookie }
    });
    assert.equal(deniedDeleteSale.status, 403);
    const deniedDetailsView = await fetch(`${baseUrl}/api/sales/${created.transno}/details`, {
      headers: { Cookie: cookie }
    });
    assert.equal(deniedDetailsView.status, 403);
    const deniedDetailsCreate = await postJson(`${baseUrl}/api/sales/${created.transno}/details`, {
      prodcode: 'AK0001',
      quantity: 1
    }, cookie);
    assert.equal(deniedDetailsCreate.status, 403);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
