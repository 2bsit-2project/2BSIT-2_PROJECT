const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DB_HOST = '127.0.0.1';
process.env.DB_PORT = '1';
process.env.SUPERADMIN_EMAIL = 'superadmin-jh@example.com';
process.env.SUPERADMIN_PASSWORD = 'super-jh-password-123';
process.env.ADMIN_EMAIL = 'admin-jh@example.com';
process.env.ADMIN_PASSWORD = 'admin-jh-password-123';

const { app } = require('../src/app');
const { ensureAdminUser, ensureSuperAdminUser, setUserPermissions } = require('../src/config/db');

async function requestJson(url, method, payload, cookie) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;
  return fetch(url, {
    method,
    headers,
    body: payload !== undefined ? JSON.stringify(payload) : undefined
  });
}

test('job history supports list, add, edit, delete, validation, and permissions', async () => {
  await ensureSuperAdminUser(process.env.SUPERADMIN_EMAIL, process.env.SUPERADMIN_PASSWORD);
  const admin = await ensureAdminUser(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);

  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    assert.equal((await fetch(`${baseUrl}/api/employees/00001/job-history`)).status, 401);

    const superLogin = await requestJson(`${baseUrl}/api/auth/login`, 'POST', {
      email: process.env.SUPERADMIN_EMAIL,
      password: process.env.SUPERADMIN_PASSWORD
    });
    const superCookie = superLogin.headers.get('set-cookie').split(';', 1)[0];

    const listResp = await fetch(`${baseUrl}/api/employees/00001/job-history`, { headers: { Cookie: superCookie } });
    assert.equal(listResp.status, 200);
    const listData = await listResp.json();
    assert.equal(listData.total, 2);
    assert.equal(listData.history[0].effdate, '2010-12-01');
    assert.equal(listData.history[0].jobcode, 'PR2');

    assert.equal((await fetch(`${baseUrl}/api/employees/99999/job-history`, { headers: { Cookie: superCookie } })).status, 404);

    const badSalary = await requestJson(`${baseUrl}/api/employees/00001/job-history`, 'POST', {
      jobcode: 'MGR',
      deptcode: 'IT',
      effdate: '2012-01-15',
      salary: -100
    }, superCookie);
    assert.equal(badSalary.status, 400);

    const addResp = await requestJson(`${baseUrl}/api/employees/00001/job-history`, 'POST', {
      jobcode: 'MGR',
      deptcode: 'IT',
      effdate: '2012-01-15',
      salary: 65000
    }, superCookie);
    assert.equal(addResp.status, 201);
    const added = (await addResp.json()).entry;
    assert.equal(added.jobcode, 'MGR');
    assert.equal(added.salary, 65000);

    const dupResp = await requestJson(`${baseUrl}/api/employees/00001/job-history`, 'POST', {
      jobcode: 'VP',
      deptcode: 'EXC',
      effdate: '2012-01-15',
      salary: 80000
    }, superCookie);
    assert.equal(dupResp.status, 409);

    const editResp = await requestJson(`${baseUrl}/api/employees/00001/job-history/2012-01-15`, 'PUT', {
      jobcode: 'VP',
      deptcode: 'EXC',
      effdate: '2012-01-15',
      salary: 82000
    }, superCookie);
    assert.equal(editResp.status, 200);
    const edited = (await editResp.json()).entry;
    assert.equal(edited.jobcode, 'VP');
    assert.equal(edited.deptcode, 'EXC');
    assert.equal(edited.salary, 82000);

    const delResp = await requestJson(`${baseUrl}/api/employees/00001/job-history/2012-01-15`, 'DELETE', undefined, superCookie);
    assert.equal(delResp.status, 200);

    assert.equal((await requestJson(`${baseUrl}/api/employees/00001/job-history/2099-01-01`, 'DELETE', undefined, superCookie)).status, 404);

    await setUserPermissions(admin.id, ['employees.view', 'job_history.view']);
    const adminLogin = await requestJson(`${baseUrl}/api/auth/login`, 'POST', {
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD
    });
    const adminCookie = adminLogin.headers.get('set-cookie').split(';', 1)[0];

    assert.equal((await fetch(`${baseUrl}/api/employees/00001/job-history`, { headers: { Cookie: adminCookie } })).status, 200);
    assert.equal((await requestJson(`${baseUrl}/api/employees/00001/job-history`, 'POST', {
      jobcode: 'MGR',
      deptcode: 'IT',
      effdate: '2015-01-01',
      salary: 70000
    }, adminCookie)).status, 403);
    assert.equal((await requestJson(`${baseUrl}/api/employees/00001/job-history/2010-12-01`, 'PUT', {
      jobcode: 'PR2',
      deptcode: 'IT',
      effdate: '2010-12-01',
      salary: 52000
    }, adminCookie)).status, 403);
    assert.equal((await requestJson(`${baseUrl}/api/employees/00001/job-history/2010-12-01`, 'DELETE', undefined, adminCookie)).status, 403);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
