const test = require('node:test');
const assert = require('node:assert/strict');

process.env.ADMIN_EMAIL = `reports-admin-${Date.now()}@example.com`;
process.env.ADMIN_PASSWORD = 'reports-admin-password';
process.env.SUPERADMIN_EMAIL = `reports-super-${Date.now()}@example.com`;
process.env.SUPERADMIN_PASSWORD = 'reports-super-password';

const { app } = require('../src/app');
const { ensureAdminUser, ensureSuperAdminUser, setUserPermissions } = require('../src/config/db');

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

test('reports part 1 endpoints return data and enforce per-report rights', async () => {
  const admin = await ensureAdminUser(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
  await ensureSuperAdminUser(process.env.SUPERADMIN_EMAIL, process.env.SUPERADMIN_PASSWORD);
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const loginRes = await postJson(`${baseUrl}/api/auth/login`, {
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD
    });
    const cookie = loginRes.headers.get('set-cookie').split(';', 1)[0];

    const pageRes = await fetch(`${baseUrl}/reports`, { headers: { Cookie: cookie } });
    assert.equal(pageRes.status, 200);
    assert.match(await pageRes.text(), /Print \/ Save as PDF/);

    const prodRes = await fetch(`${baseUrl}/api/reports/products`, { headers: { Cookie: cookie } });
    assert.equal(prodRes.status, 200);
    assert.ok((await prodRes.json()).rows.length > 0);

    const activeEmpRes = await fetch(`${baseUrl}/api/reports/employees/active`, { headers: { Cookie: cookie } });
    assert.equal(activeEmpRes.status, 200);
    const activeRows = (await activeEmpRes.json()).rows;
    assert.ok(activeRows.length > 0);
    assert.ok(activeRows.every((e) => e.status === 'Active'));

    const allEmpRes = await fetch(`${baseUrl}/api/reports/employees/all`, { headers: { Cookie: cookie } });
    assert.equal(allEmpRes.status, 200);
    assert.ok((await allEmpRes.json()).rows.length >= activeRows.length);

    const jobHistRes = await fetch(`${baseUrl}/api/reports/employees/job-history`, { headers: { Cookie: cookie } });
    assert.equal(jobHistRes.status, 200);
    assert.ok((await jobHistRes.json()).rows.length > 0);

    await setUserPermissions(admin.id, ['reports.products']);
    const allowedProd = await fetch(`${baseUrl}/api/reports/products`, { headers: { Cookie: cookie } });
    assert.equal(allowedProd.status, 200);
    const deniedEmp = await fetch(`${baseUrl}/api/reports/employees/active`, { headers: { Cookie: cookie } });
    assert.equal(deniedEmp.status, 403);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
