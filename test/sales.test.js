const test = require('node:test');
const assert = require('node:assert/strict');

process.env.ADMIN_EMAIL = `sales-admin-${Date.now()}@example.com`;
process.env.ADMIN_PASSWORD = 'sales-admin-password';

const { app } = require('../src/app');
const { ensureAdminUser } = require('../src/config/db');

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

test('sales list, search, and auto-numbered new sale header work end to end', async () => {
  await ensureAdminUser(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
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
    const searchData = await searchRes.json();
    assert.equal(searchData.sales.length, 1);
    assert.equal(searchData.sales[0].transno, 'TR000001');

    const nextRes = await fetch(`${baseUrl}/api/sales/next-number`, { headers: { Cookie: cookie } });
    assert.equal(nextRes.status, 200);
    const nextNumber = (await nextRes.json()).transno;
    assert.match(nextNumber, /^TR\d{6}$/);

    const createRes = await postJson(`${baseUrl}/api/sales`, {
      salesdate: '2026-04-01',
      custno: 'C0001',
      empno: '00005'
    }, cookie);
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()).sale;
    assert.equal(created.transno, nextNumber);
    assert.equal(created.custno, 'C0001');
    assert.equal(created.empno, '00005');
    assert.equal(created.status, 'Active');

    const invalidRes = await postJson(`${baseUrl}/api/sales`, {
      salesdate: '2026-04-01',
      custno: 'NOPE',
      empno: '00005'
    }, cookie);
    assert.equal(invalidRes.status, 400);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
