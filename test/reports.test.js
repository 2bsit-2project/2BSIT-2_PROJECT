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

    const topCustRes = await fetch(`${baseUrl}/api/reports/top-customers?startDate=2010-06-01&endDate=2010-07-31&topN=3`, { headers: { Cookie: cookie } });
    assert.equal(topCustRes.status, 200);
    const topCust = await topCustRes.json();
    assert.equal(topCust.rows.length, 3);
    assert.ok(topCust.rows[0].totalSales >= topCust.rows[1].totalSales);

    const topProdRes = await fetch(`${baseUrl}/api/reports/top-products?topN=5`, { headers: { Cookie: cookie } });
    assert.equal(topProdRes.status, 200);
    const topProd = await topProdRes.json();
    assert.equal(topProd.rows.length, 5);
    assert.ok(topProd.rows[0].totalRevenue >= topProd.rows[1].totalRevenue);

    const topSalesRes = await fetch(`${baseUrl}/api/reports/top-sales?startDate=2010-07-01&endDate=2010-07-31&topN=2`, { headers: { Cookie: cookie } });
    assert.equal(topSalesRes.status, 200);
    const topSales = await topSalesRes.json();
    assert.equal(topSales.rows.length, 2);
    assert.ok(topSales.rows[0].saleTotal >= topSales.rows[1].saleTotal);

    await setUserPermissions(admin.id, ['reports.products', 'reports.top_sales']);
    const allowedProd = await fetch(`${baseUrl}/api/reports/products`, { headers: { Cookie: cookie } });
    assert.equal(allowedProd.status, 200);
    const allowedTopSales = await fetch(`${baseUrl}/api/reports/top-sales`, { headers: { Cookie: cookie } });
    assert.equal(allowedTopSales.status, 200);
    const deniedTopCust = await fetch(`${baseUrl}/api/reports/top-customers`, { headers: { Cookie: cookie } });
    assert.equal(deniedTopCust.status, 403);
    const deniedEmp = await fetch(`${baseUrl}/api/reports/employees/active`, { headers: { Cookie: cookie } });
    assert.equal(deniedEmp.status, 403);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
