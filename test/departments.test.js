const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DB_HOST = '127.0.0.1';
process.env.DB_PORT = '1';
process.env.ADMIN_EMAIL = 'dept-admin@example.com';
process.env.ADMIN_PASSWORD = 'admin-password-123';
process.env.SUPERADMIN_EMAIL = 'dept-superadmin@example.com';
process.env.SUPERADMIN_PASSWORD = 'superadmin-password-123';

const { app } = require('../src/app');
const { ensureAdminUser, ensureSuperAdminUser, createUser, setUserPermissions } = require('../src/config/db');

async function requestJson(url, method, payload, cookie) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;
  return fetch(url, {
    method,
    headers,
    body: payload !== undefined ? JSON.stringify(payload) : undefined
  });
}

test('department list, CRUD, soft delete/restore, and permission checks work end to end', async () => {
  const admin = await ensureAdminUser(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);
  await ensureSuperAdminUser(process.env.SUPERADMIN_EMAIL, process.env.SUPERADMIN_PASSWORD);
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const anonPage = await fetch(`${baseUrl}/departments`, { redirect: 'manual' });
    assert.equal(anonPage.status, 302);
    assert.equal(anonPage.headers.get('location'), '/login');

    const anonApi = await fetch(`${baseUrl}/api/departments`);
    assert.equal(anonApi.status, 401);

    const superLogin = await requestJson(`${baseUrl}/api/auth/login`, 'POST', {
      email: process.env.SUPERADMIN_EMAIL,
      password: process.env.SUPERADMIN_PASSWORD
    });
    assert.equal(superLogin.status, 200);
    const superCookie = superLogin.headers.get('set-cookie').split(';', 1)[0];

    const pageResp = await fetch(`${baseUrl}/departments`, { headers: { Cookie: superCookie } });
    assert.equal(pageResp.status, 200);
    const html = await pageResp.text();
    assert.match(html, /Department Directory/);
    assert.match(html, /department-form/);

    const listResp = await fetch(`${baseUrl}/api/departments`, { headers: { Cookie: superCookie } });
    assert.equal(listResp.status, 200);
    const listData = await listResp.json();
    assert.equal(listData.total, 8);
    assert.equal(listData.departments[0].deptcode, 'ACT');
    assert.equal(listData.departments[0].deptname, 'Accounting');

    const byName = await (await fetch(`${baseUrl}/api/departments?search=Human`, { headers: { Cookie: superCookie } })).json();
    assert.equal(byName.total, 1);
    assert.equal(byName.departments[0].deptcode, 'HRD');

    const byCode = await (await fetch(`${baseUrl}/api/departments?search=whs`, { headers: { Cookie: superCookie } })).json();
    assert.equal(byCode.total, 1);
    assert.equal(byCode.departments[0].deptname, 'Warehouse');

    const badStatus = await fetch(`${baseUrl}/api/departments?status=deleted`, { headers: { Cookie: superCookie } });
    assert.equal(badStatus.status, 400);

    const createExplicit = await requestJson(`${baseUrl}/api/departments`, 'POST', {
      deptcode: 'mkt',
      deptname: 'Marketing'
    }, superCookie);
    assert.equal(createExplicit.status, 201);
    const createdExplicit = (await createExplicit.json()).department;
    assert.equal(createdExplicit.deptcode, 'MKT');
    assert.equal(createdExplicit.deptname, 'Marketing');
    assert.equal(createdExplicit.status, 'Active');

    const createAuto = await requestJson(`${baseUrl}/api/departments`, 'POST', {
      deptname: 'Quality Assurance'
    }, superCookie);
    assert.equal(createAuto.status, 201);
    const createdAuto = (await createAuto.json()).department;
    assert.equal(createdAuto.deptcode, 'D01');
    assert.equal(createdAuto.deptname, 'Quality Assurance');

    const duplicate = await requestJson(`${baseUrl}/api/departments`, 'POST', {
      deptcode: 'MKT',
      deptname: 'Duplicate Dept'
    }, superCookie);
    assert.equal(duplicate.status, 409);

    const invalidBlank = await requestJson(`${baseUrl}/api/departments`, 'POST', {
      deptcode: 'OPS',
      deptname: ''
    }, superCookie);
    assert.equal(invalidBlank.status, 400);

    const invalidCode = await requestJson(`${baseUrl}/api/departments`, 'POST', {
      deptcode: 'TOOLONG',
      deptname: 'Operations'
    }, superCookie);
    assert.equal(invalidCode.status, 400);

    const getOne = await fetch(`${baseUrl}/api/departments/MKT`, { headers: { Cookie: superCookie } });
    assert.equal(getOne.status, 200);
    assert.equal((await getOne.json()).department.deptname, 'Marketing');

    const updateResp = await requestJson(`${baseUrl}/api/departments/MKT`, 'PUT', {
      deptname: 'Marketing & Communications'
    }, superCookie);
    assert.equal(updateResp.status, 200);
    assert.equal((await updateResp.json()).department.deptname, 'Marketing & Communications');

    const deleteResp = await requestJson(`${baseUrl}/api/departments/MKT`, 'DELETE', undefined, superCookie);
    assert.equal(deleteResp.status, 200);
    assert.equal((await deleteResp.json()).department.status, 'Inactive');

    const inactiveList = await (await fetch(`${baseUrl}/api/departments?status=Inactive`, { headers: { Cookie: superCookie } })).json();
    assert.equal(inactiveList.total, 1);
    assert.equal(inactiveList.departments[0].deptcode, 'MKT');

    const restoreResp = await requestJson(`${baseUrl}/api/departments/MKT/restore`, 'PATCH', undefined, superCookie);
    assert.equal(restoreResp.status, 200);
    assert.equal((await restoreResp.json()).department.status, 'Active');

    const notFound = await fetch(`${baseUrl}/api/departments/ZZZZZ`, { headers: { Cookie: superCookie } });
    assert.equal(notFound.status, 404);

    // Regular user cannot access departments
    const regularEmail = 'dept-regular@example.com';
    const regRegister = await requestJson(`${baseUrl}/api/users`, 'POST', {
      name: 'Regular Employee',
      email: regularEmail,
      password: 'regular-password-123'
    });
    assert.equal(regRegister.status, 201);
    const regUser = (await regRegister.json()).user;
    const approveResp = await requestJson(`${baseUrl}/api/superadmin/users/${regUser.id}/approve`, 'PATCH', {}, superCookie);
    assert.equal(approveResp.status, 200);

    const regLogin = await requestJson(`${baseUrl}/api/auth/login`, 'POST', {
      email: regularEmail,
      password: 'regular-password-123'
    });
    assert.equal(regLogin.status, 200);
    const regCookie = regLogin.headers.get('set-cookie').split(';', 1)[0];

    assert.equal((await fetch(`${baseUrl}/departments`, { headers: { Cookie: regCookie } })).status, 403);
    assert.equal((await fetch(`${baseUrl}/api/departments`, { headers: { Cookie: regCookie } })).status, 403);

    // Admin with view-only permission cannot create, edit, or delete
    await setUserPermissions(admin.id, ['departments.view']);
    const adminLogin = await requestJson(`${baseUrl}/api/auth/login`, 'POST', {
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD
    });
    assert.equal(adminLogin.status, 200);
    const adminCookie = adminLogin.headers.get('set-cookie').split(';', 1)[0];

    assert.equal((await fetch(`${baseUrl}/api/departments`, { headers: { Cookie: adminCookie } })).status, 200);
    assert.equal((await requestJson(`${baseUrl}/api/departments`, 'POST', { deptcode: 'LOG', deptname: 'Logistics' }, adminCookie)).status, 403);
    assert.equal((await requestJson(`${baseUrl}/api/departments/ACT`, 'PUT', { deptname: 'Accounting Updated' }, adminCookie)).status, 403);
    assert.equal((await requestJson(`${baseUrl}/api/departments/ACT`, 'DELETE', undefined, adminCookie)).status, 403);
    assert.equal((await requestJson(`${baseUrl}/api/departments/ACT/restore`, 'PATCH', undefined, adminCookie)).status, 403);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
