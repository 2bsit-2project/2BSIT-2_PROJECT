const test = require('node:test');
const assert = require('node:assert/strict');

process.env.DB_HOST = '127.0.0.1';
process.env.DB_PORT = '1';
process.env.SUPERADMIN_EMAIL = 'superadmin-job@example.com';
process.env.SUPERADMIN_PASSWORD = 'super-job-password-123';
process.env.ADMIN_EMAIL = 'admin-job@example.com';
process.env.ADMIN_PASSWORD = 'admin-job-password-123';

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

test('job list, CRUD, soft delete/restore, and permission checks work end to end', async () => {
  await ensureSuperAdminUser(process.env.SUPERADMIN_EMAIL, process.env.SUPERADMIN_PASSWORD);
  const admin = await ensureAdminUser(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD);

  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const unauthPage = await fetch(`${baseUrl}/jobs`, { redirect: 'manual' });
    assert.equal(unauthPage.status, 302);
    const unauthApi = await fetch(`${baseUrl}/api/jobs`);
    assert.equal(unauthApi.status, 401);

    const superLogin = await requestJson(`${baseUrl}/api/auth/login`, 'POST', {
      email: process.env.SUPERADMIN_EMAIL,
      password: process.env.SUPERADMIN_PASSWORD
    });
    assert.equal(superLogin.status, 200);
    const superCookie = superLogin.headers.get('set-cookie').split(';', 1)[0];

    const jobsPage = await fetch(`${baseUrl}/jobs`, { headers: { Cookie: superCookie } });
    assert.equal(jobsPage.status, 200);
    assert.match(await jobsPage.text(), /Jobs \| Hope, Inc\. ERP/);

    const listResp = await fetch(`${baseUrl}/api/jobs`, { headers: { Cookie: superCookie } });
    assert.equal(listResp.status, 200);
    const listData = await listResp.json();
    assert.equal(listData.total, 14);
    assert.ok(listData.jobs.some((item) => item.jobcode === 'PRES' && item.jobdesc === 'President'));
    assert.ok(listData.jobs.some((item) => item.jobcode === 'HRS' && item.jobdesc === 'HR Specialist'));

    const searchResp = await fetch(`${baseUrl}/api/jobs?search=programmer`, { headers: { Cookie: superCookie } });
    assert.equal(searchResp.status, 200);
    const searchData = await searchResp.json();
    assert.equal(searchData.total, 2);
    assert.ok(searchData.jobs.some((item) => item.jobcode === 'PR1'));
    assert.ok(searchData.jobs.some((item) => item.jobcode === 'PR2'));

    const badStatus = await fetch(`${baseUrl}/api/jobs?status=bogus`, { headers: { Cookie: superCookie } });
    assert.equal(badStatus.status, 400);

    const badCreate = await requestJson(`${baseUrl}/api/jobs`, 'POST', { jobcode: 'DEVOPS', jobdesc: '' }, superCookie);
    assert.equal(badCreate.status, 400);

    const createResp = await requestJson(`${baseUrl}/api/jobs`, 'POST', { jobcode: 'qa1', jobdesc: 'QA Engineer' }, superCookie);
    assert.equal(createResp.status, 201);
    const created = (await createResp.json()).job;
    assert.equal(created.jobcode, 'QA1');
    assert.equal(created.jobdesc, 'QA Engineer');
    assert.equal(created.status, 'Active');

    const dupResp = await requestJson(`${baseUrl}/api/jobs`, 'POST', { jobcode: 'QA1', jobdesc: 'Duplicate QA' }, superCookie);
    assert.equal(dupResp.status, 409);

    const autoResp = await requestJson(`${baseUrl}/api/jobs`, 'POST', { jobdesc: 'Operations Lead' }, superCookie);
    assert.equal(autoResp.status, 201);
    const autoCreated = (await autoResp.json()).job;
    assert.equal(autoCreated.jobcode, 'J01');

    const getResp = await fetch(`${baseUrl}/api/jobs/QA1`, { headers: { Cookie: superCookie } });
    assert.equal(getResp.status, 200);
    assert.equal((await getResp.json()).job.jobdesc, 'QA Engineer');

    const editResp = await requestJson(`${baseUrl}/api/jobs/QA1`, 'PUT', { jobdesc: 'Senior QA Engineer' }, superCookie);
    assert.equal(editResp.status, 200);
    assert.equal((await editResp.json()).job.jobdesc, 'Senior QA Engineer');

    const deleteResp = await requestJson(`${baseUrl}/api/jobs/QA1`, 'DELETE', undefined, superCookie);
    assert.equal(deleteResp.status, 200);
    assert.equal((await deleteResp.json()).job.status, 'Inactive');

    const inactiveList = await (await fetch(`${baseUrl}/api/jobs?status=Inactive`, { headers: { Cookie: superCookie } })).json();
    assert.equal(inactiveList.total, 1);
    assert.equal(inactiveList.jobs[0].jobcode, 'QA1');

    const restoreResp = await requestJson(`${baseUrl}/api/jobs/QA1/restore`, 'PATCH', undefined, superCookie);
    assert.equal(restoreResp.status, 200);
    assert.equal((await restoreResp.json()).job.status, 'Active');

    const notFound = await fetch(`${baseUrl}/api/jobs/ZZZZ`, { headers: { Cookie: superCookie } });
    assert.equal(notFound.status, 404);

    const regularEmail = 'job-regular@example.com';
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

    assert.equal((await fetch(`${baseUrl}/jobs`, { headers: { Cookie: regCookie } })).status, 403);
    assert.equal((await fetch(`${baseUrl}/api/jobs`, { headers: { Cookie: regCookie } })).status, 403);

    await setUserPermissions(admin.id, ['jobs.view']);
    const adminLogin = await requestJson(`${baseUrl}/api/auth/login`, 'POST', {
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD
    });
    assert.equal(adminLogin.status, 200);
    const adminCookie = adminLogin.headers.get('set-cookie').split(';', 1)[0];

    assert.equal((await fetch(`${baseUrl}/api/jobs`, { headers: { Cookie: adminCookie } })).status, 200);
    assert.equal((await requestJson(`${baseUrl}/api/jobs`, 'POST', { jobcode: 'DEV1', jobdesc: 'Developer 1' }, adminCookie)).status, 403);
    assert.equal((await requestJson(`${baseUrl}/api/jobs/PRES`, 'PUT', { jobdesc: 'President Updated' }, adminCookie)).status, 403);
    assert.equal((await requestJson(`${baseUrl}/api/jobs/PRES`, 'DELETE', undefined, adminCookie)).status, 403);
    assert.equal((await requestJson(`${baseUrl}/api/jobs/PRES/restore`, 'PATCH', undefined, adminCookie)).status, 403);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
