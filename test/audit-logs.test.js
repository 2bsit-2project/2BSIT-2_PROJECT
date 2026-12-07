const test = require('node:test');
const assert = require('node:assert/strict');

process.env.ADMIN_EMAIL = `audit-admin-${Date.now()}@example.com`;
process.env.ADMIN_PASSWORD = 'audit-admin-password';
process.env.SUPERADMIN_EMAIL = `audit-super-${Date.now()}@example.com`;
process.env.SUPERADMIN_PASSWORD = 'audit-super-password';

const { app } = require('../src/app');
const { ensureAdminUser, ensureSuperAdminUser } = require('../src/config/db');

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

test('audit log viewer is restricted to superadmin and records sales actions', async () => {
  await ensureAdminUser(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
  await ensureSuperAdminUser(process.env.SUPERADMIN_EMAIL, process.env.SUPERADMIN_PASSWORD);
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const anonLogs = await fetch(`${baseUrl}/api/audit-logs`);
    assert.equal(anonLogs.status, 401);

    const adminLogin = await postJson(`${baseUrl}/api/auth/login`, {
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD
    });
    const adminCookie = adminLogin.headers.get('set-cookie').split(';', 1)[0];

    const adminPage = await fetch(`${baseUrl}/audit-logs`, { headers: { Cookie: adminCookie } });
    assert.equal(adminPage.status, 403);
    const adminApi = await fetch(`${baseUrl}/api/audit-logs`, { headers: { Cookie: adminCookie } });
    assert.equal(adminApi.status, 403);

    const superLogin = await postJson(`${baseUrl}/api/auth/login`, {
      email: process.env.SUPERADMIN_EMAIL,
      password: process.env.SUPERADMIN_PASSWORD
    });
    const superCookie = superLogin.headers.get('set-cookie').split(';', 1)[0];

    const superPage = await fetch(`${baseUrl}/audit-logs`, { headers: { Cookie: superCookie } });
    assert.equal(superPage.status, 200);
    assert.match(await superPage.text(), /Audit Log Viewer/);

    const createSaleRes = await postJson(`${baseUrl}/api/sales`, {
      salesdate: '2010-08-25',
      custno: 'C0001',
      empno: '00005'
    }, superCookie);
    assert.equal(createSaleRes.status, 201);
    const sale = (await createSaleRes.json()).sale;

    const addLineRes = await postJson(`${baseUrl}/api/sales/${sale.transno}/details`, {
      prodcode: 'MD0001',
      quantity: 2
    }, superCookie);
    assert.equal(addLineRes.status, 201);

    const payRes = await postJson(`${baseUrl}/api/sales/${sale.transno}/payments`, {
      paydate: '2010-08-26',
      amount: 100
    }, superCookie);
    assert.equal(payRes.status, 201);

    const delSaleRes = await fetch(`${baseUrl}/api/sales/${sale.transno}`, {
      method: 'DELETE',
      headers: { Cookie: superCookie }
    });
    assert.equal(delSaleRes.status, 200);

    const restoreSaleRes = await fetch(`${baseUrl}/api/sales/${sale.transno}/restore`, {
      method: 'PATCH',
      headers: { Cookie: superCookie }
    });
    assert.equal(restoreSaleRes.status, 200);

    const logsRes = await fetch(`${baseUrl}/api/audit-logs?tableName=sales&search=${encodeURIComponent(sale.transno)}`, {
      headers: { Cookie: superCookie }
    });
    assert.equal(logsRes.status, 200);
    const { logs } = await logsRes.json();
    const actions = logs.map((l) => l.action);
    assert.ok(actions.includes('ADD'));
    assert.ok(actions.includes('DELETE'));
    assert.ok(actions.includes('RESTORE'));

    const detailLogsRes = await fetch(`${baseUrl}/api/audit-logs?tableName=salesdetail&search=${encodeURIComponent(sale.transno)}`, {
      headers: { Cookie: superCookie }
    });
    assert.equal(detailLogsRes.status, 200);
    assert.ok((await detailLogsRes.json()).logs.some((l) => l.action === 'ADD'));

    const payLogsRes = await fetch(`${baseUrl}/api/audit-logs?tableName=payment`, {
      headers: { Cookie: superCookie }
    });
    assert.equal(payLogsRes.status, 200);
    assert.ok((await payLogsRes.json()).logs.some((l) => l.action === 'ADD'));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
