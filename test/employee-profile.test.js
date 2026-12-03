const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DB_HOST = '127.0.0.1';
process.env.DB_PORT = '1';
process.env.SUPERADMIN_EMAIL = 'superadmin-prof@example.com';
process.env.SUPERADMIN_PASSWORD = 'super-prof-password-123';
process.env.ADMIN_EMAIL = 'admin-prof@example.com';
process.env.ADMIN_PASSWORD = 'admin-prof-password-123';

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

test('employee profile page and timeline API return employee details and ordered history', async () => {
  await ensureSuperAdminUser(process.env.SUPERADMIN_EMAIL, process.env.SUPERADMIN_PASSWORD);
  const admin = await ensureAdminUser(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);

  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    assert.equal((await fetch(`${baseUrl}/employees/00001`, { redirect: 'manual' })).status, 302);
    assert.equal((await fetch(`${baseUrl}/api/employees/00001/profile`)).status, 401);

    const loginResp = await requestJson(`${baseUrl}/api/auth/login`, 'POST', {
      email: process.env.SUPERADMIN_EMAIL,
      password: process.env.SUPERADMIN_PASSWORD
    });
    const cookie = loginResp.headers.get('set-cookie').split(';', 1)[0];

    const pageResp = await fetch(`${baseUrl}/employees/00001`, { headers: { Cookie: cookie } });
    assert.equal(pageResp.status, 200);
    assert.match(await pageResp.text(), /Job Timeline/);

    const profileResp = await fetch(`${baseUrl}/api/employees/00001/profile`, { headers: { Cookie: cookie } });
    assert.equal(profileResp.status, 200);
    const data = await profileResp.json();
    assert.equal(data.employee.empno, '00001');
    assert.equal(data.employee.lastname, 'Smith');
    assert.equal(data.currentPosition.jobcode, 'PR2');
    assert.equal(data.currentPosition.deptcode, 'IT');
    assert.equal(data.currentPosition.salary, 50000);
    assert.equal(data.timeline.length, 2);
    assert.equal(data.timeline[0].effdate, '2010-12-01');
    assert.equal(data.timeline[1].effdate, '2010-05-11');

    const missingResp = await fetch(`${baseUrl}/api/employees/99999/profile`, { headers: { Cookie: cookie } });
    assert.equal(missingResp.status, 404);

    await setUserPermissions(admin.id, ['employees.view']);
    const adminLogin = await requestJson(`${baseUrl}/api/auth/login`, 'POST', {
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD
    });
    const adminCookie = adminLogin.headers.get('set-cookie').split(';', 1)[0];

    const restrictedResp = await fetch(`${baseUrl}/api/employees/00001/profile`, { headers: { Cookie: adminCookie } });
    assert.equal(restrictedResp.status, 200);
    const restrictedText = await restrictedResp.text();
    assert.equal(restrictedText.includes('"salary"'), false);
    const restrictedData = JSON.parse(restrictedText);
    assert.equal(restrictedData.canViewJobHistory, false);
    assert.equal(restrictedData.currentPosition, null);
    assert.deepEqual(restrictedData.timeline, []);

    assert.equal((await fetch(`${baseUrl}/api/employees/00001/job-history`, { headers: { Cookie: adminCookie } })).status, 403);

    await setUserPermissions(admin.id, ['employees.view', 'job_history.view']);
    const allowedResp = await fetch(`${baseUrl}/api/employees/00001/profile`, { headers: { Cookie: adminCookie } });
    assert.equal(allowedResp.status, 200);
    const allowedData = await allowedResp.json();
    assert.equal(allowedData.canViewJobHistory, true);
    assert.equal(allowedData.currentPosition.salary, 50000);
    assert.equal(allowedData.timeline.length, 2);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
