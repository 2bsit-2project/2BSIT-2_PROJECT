const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DB_HOST = '127.0.0.1';
process.env.DB_PORT = '1';
process.env.SUPERADMIN_EMAIL = 'superadmin-emp@example.com';
process.env.SUPERADMIN_PASSWORD = 'super-emp-password-123';
process.env.ADMIN_EMAIL = 'admin-emp@example.com';
process.env.ADMIN_PASSWORD = 'admin-emp-password-123';

const { app } = require('../src/app');
const { ensureAdminUser, ensureSuperAdminUser, setUserPermissions } = require('../src/config/db');

async function requestJson(url, method, payload, cookie) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) {
    headers.Cookie = cookie;
  }
  return fetch(url, {
    method,
    headers,
    body: payload !== undefined ? JSON.stringify(payload) : undefined
  });
}

test('employee list supports search, gender and status filters, and permission checks', async () => {
  await ensureSuperAdminUser(process.env.SUPERADMIN_EMAIL, process.env.SUPERADMIN_PASSWORD);
  const admin = await ensureAdminUser(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);

  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const anonPage = await fetch(`${baseUrl}/employees`, { redirect: 'manual' });
    assert.equal(anonPage.status, 302);
    assert.equal(anonPage.headers.get('location'), '/login');

    const anonApi = await fetch(`${baseUrl}/api/employees`);
    assert.equal(anonApi.status, 401);

    const superLogin = await requestJson(`${baseUrl}/api/auth/login`, 'POST', {
      email: process.env.SUPERADMIN_EMAIL,
      password: process.env.SUPERADMIN_PASSWORD
    });
    assert.equal(superLogin.status, 200);
    const superCookie = superLogin.headers.get('set-cookie').split(';', 1)[0];

    const pageResp = await fetch(`${baseUrl}/employees`, { headers: { Cookie: superCookie } });
    assert.equal(pageResp.status, 200);
    assert.match(await pageResp.text(), /Employee Directory/);

    const activeResp = await fetch(`${baseUrl}/api/employees`, { headers: { Cookie: superCookie } });
    assert.equal(activeResp.status, 200);
    const activeData = await activeResp.json();
    assert.equal(activeData.total, 27);
    assert.equal(activeData.employees[0].empno, '00001');
    assert.equal(activeData.employees[0].lastname, 'Smith');

    const allResp = await fetch(`${baseUrl}/api/employees?status=All`, { headers: { Cookie: superCookie } });
    assert.equal(allResp.status, 200);
    assert.equal((await allResp.json()).total, 32);

    const inactiveResp = await fetch(`${baseUrl}/api/employees?status=Inactive`, { headers: { Cookie: superCookie } });
    assert.equal(inactiveResp.status, 200);
    const inactiveData = await inactiveResp.json();
    assert.equal(inactiveData.total, 5);
    assert.ok(inactiveData.employees.every((e) => e.status === 'Inactive' && e.sepdate !== null));

    const searchResp = await fetch(`${baseUrl}/api/employees?search=Smith`, { headers: { Cookie: superCookie } });
    assert.equal(searchResp.status, 200);
    const searchData = await searchResp.json();
    assert.equal(searchData.total, 2);

    const femaleSmithResp = await fetch(`${baseUrl}/api/employees?search=Smith&gender=F`, { headers: { Cookie: superCookie } });
    assert.equal(femaleSmithResp.status, 200);
    const femaleSmith = await femaleSmithResp.json();
    assert.equal(femaleSmith.total, 1);
    assert.equal(femaleSmith.employees[0].empno, '00003');
    assert.equal(femaleSmith.employees[0].firstname, 'Jane');

    const byIdResp = await fetch(`${baseUrl}/api/employees/00001`, { headers: { Cookie: superCookie } });
    assert.equal(byIdResp.status, 200);
    assert.equal((await byIdResp.json()).employee.firstname, 'John');

    const missingResp = await fetch(`${baseUrl}/api/employees/99999`, { headers: { Cookie: superCookie } });
    assert.equal(missingResp.status, 404);

    assert.equal((await fetch(`${baseUrl}/api/employees?gender=X`, { headers: { Cookie: superCookie } })).status, 400);
    assert.equal((await fetch(`${baseUrl}/api/employees?status=invalid`, { headers: { Cookie: superCookie } })).status, 400);

    const regularEmail = 'emp-regular@example.com';
    const regRegister = await requestJson(`${baseUrl}/api/users`, 'POST', {
      name: 'Regular Employee',
      email: regularEmail,
      password: 'regular-password-123'
    });
    assert.equal(regRegister.status, 201);
    const regUser = (await regRegister.json()).user;
    await requestJson(`${baseUrl}/api/superadmin/users/${regUser.id}/approve`, 'PATCH', {}, superCookie);

    const regLogin = await requestJson(`${baseUrl}/api/auth/login`, 'POST', {
      email: regularEmail,
      password: 'regular-password-123'
    });
    const regCookie = regLogin.headers.get('set-cookie').split(';', 1)[0];
    assert.equal((await fetch(`${baseUrl}/employees`, { headers: { Cookie: regCookie } })).status, 403);
    assert.equal((await fetch(`${baseUrl}/api/employees`, { headers: { Cookie: regCookie } })).status, 403);

    await setUserPermissions(admin.id, ['employees.view']);
    const adminLogin = await requestJson(`${baseUrl}/api/auth/login`, 'POST', {
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD
    });
    const adminCookie = adminLogin.headers.get('set-cookie').split(';', 1)[0];
    assert.equal((await fetch(`${baseUrl}/api/employees`, { headers: { Cookie: adminCookie } })).status, 200);
    assert.equal((await requestJson(`${baseUrl}/api/employees`, 'POST', {
      lastname: 'Blocked',
      firstname: 'Admin',
      gender: 'M',
      birthdate: '1992-01-01',
      hiredate: '2020-01-01'
    }, adminCookie)).status, 403);
    assert.equal((await requestJson(`${baseUrl}/api/employees/00001`, 'PUT', {
      lastname: 'Smith',
      firstname: 'John',
      gender: 'M',
      birthdate: '1985-02-20',
      hiredate: '2010-05-11'
    }, adminCookie)).status, 403);

    const badCreate = await requestJson(`${baseUrl}/api/employees`, 'POST', {
      lastname: 'Santos',
      firstname: 'Maria',
      gender: 'F',
      birthdate: '2020-05-01',
      hiredate: '2015-01-01'
    }, superCookie);
    assert.equal(badCreate.status, 400);

    const createExplicit = await requestJson(`${baseUrl}/api/employees`, 'POST', {
      empno: '00070',
      lastname: 'Santos',
      firstname: 'Maria',
      gender: 'F',
      birthdate: '1995-04-12',
      hiredate: '2021-06-01'
    }, superCookie);
    assert.equal(createExplicit.status, 201);
    const createdExplicit = (await createExplicit.json()).employee;
    assert.equal(createdExplicit.empno, '00070');
    assert.equal(createdExplicit.lastname, 'Santos');
    assert.equal(createdExplicit.status, 'Active');

    const dupCreate = await requestJson(`${baseUrl}/api/employees`, 'POST', {
      empno: '00070',
      lastname: 'Dup',
      firstname: 'User',
      gender: 'M',
      birthdate: '1990-01-01',
      hiredate: '2021-06-01'
    }, superCookie);
    assert.equal(dupCreate.status, 409);

    const createAuto = await requestJson(`${baseUrl}/api/employees`, 'POST', {
      lastname: 'Reyes',
      firstname: 'Carlo',
      gender: 'M',
      birthdate: '1994-03-15',
      hiredate: '2022-02-01'
    }, superCookie);
    assert.equal(createAuto.status, 201);
    const createdAuto = (await createAuto.json()).employee;
    assert.equal(createdAuto.empno, '00071');

    const editResp = await requestJson(`${baseUrl}/api/employees/00070`, 'PUT', {
      lastname: 'Santos-Cruz',
      firstname: 'Maria',
      gender: 'F',
      birthdate: '1995-04-12',
      hiredate: '2021-06-15'
    }, superCookie);
    assert.equal(editResp.status, 200);
    const edited = (await editResp.json()).employee;
    assert.equal(edited.lastname, 'Santos-Cruz');
    assert.equal(edited.hiredate, '2021-06-15');

    const editMissing = await requestJson(`${baseUrl}/api/employees/99999`, 'PUT', {
      lastname: 'Nobody',
      firstname: 'Test',
      gender: 'M',
      birthdate: '1990-01-01',
      hiredate: '2020-01-01'
    }, superCookie);
    assert.equal(editMissing.status, 404);

    assert.equal((await requestJson(`${baseUrl}/api/employees/00070`, 'DELETE', { sepdate: '2024-12-01' }, adminCookie)).status, 403);
    assert.equal((await requestJson(`${baseUrl}/api/employees/00070/restore`, 'PATCH', undefined, adminCookie)).status, 403);

    const badSepDate = await requestJson(`${baseUrl}/api/employees/00070`, 'DELETE', { sepdate: '2020-01-01' }, superCookie);
    assert.equal(badSepDate.status, 400);

    const deactivateExplicit = await requestJson(`${baseUrl}/api/employees/00070`, 'DELETE', { sepdate: '2024-12-01' }, superCookie);
    assert.equal(deactivateExplicit.status, 200);
    const deactivatedExplicit = (await deactivateExplicit.json()).employee;
    assert.equal(deactivatedExplicit.status, 'Inactive');
    assert.equal(deactivatedExplicit.sepdate, '2024-12-01');

    const deactivateDefault = await requestJson(`${baseUrl}/api/employees/00071`, 'DELETE', {}, superCookie);
    assert.equal(deactivateDefault.status, 200);
    const deactivatedDefault = (await deactivateDefault.json()).employee;
    assert.equal(deactivatedDefault.status, 'Inactive');
    assert.match(deactivatedDefault.sepdate, /^\d{4}-\d{2}-\d{2}$/);

    const restoreResp = await requestJson(`${baseUrl}/api/employees/00070/restore`, 'PATCH', undefined, superCookie);
    assert.equal(restoreResp.status, 200);
    const restored = (await restoreResp.json()).employee;
    assert.equal(restored.status, 'Active');
    assert.equal(restored.sepdate, null);

    assert.equal((await requestJson(`${baseUrl}/api/employees/99999`, 'DELETE', {}, superCookie)).status, 404);
    assert.equal((await requestJson(`${baseUrl}/api/employees/99999/restore`, 'PATCH', undefined, superCookie)).status, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
