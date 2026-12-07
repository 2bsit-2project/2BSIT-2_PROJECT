const express = require('express');
const path = require('path');
const { createHash, randomBytes } = require('node:crypto');
const { PORT, NODE_ENV } = require('./config/env');
const {
  connectDatabase,
  getDbStatus,
  listManagedUsers,
  getUserById,
  getUserByEmail,
  createUser,
  ensureAdminUser,
  approvePendingUser,
  setUserRole,
  setUserPermissions,

  updateManagedUser,
  setUserBlocked,
  updateUserPassword,
  createPasswordResetToken,
  deletePasswordResetTokens,
  resetPasswordWithToken,
  createSession,
  getSession,
  deleteSession,
  updateUserStatus
  listCustomers,
  getCustomerByNo,
  createCustomer,
  updateCustomer,
  setCustomerStatus,
  VALID_PAYTERMS,
  listProducts,
  getProductByCode,
  createProduct,
  updateProduct,
  setProductStatus,
  VALID_UNITS,
  listPriceHistory,
  addPriceHistory,
  updatePriceHistory,
  deletePriceHistory,
  listDepartments,
  getDepartmentByCode,
  createDepartment,
  updateDepartment,
  setDepartmentStatus,
  listJobs,
  getJobByCode,
  createJob,
  updateJob,
  setJobStatus,
  VALID_GENDERS,
  listEmployees,
  getEmployeeByNo,
  createEmployee,
  updateEmployee,
  setEmployeeStatus,
  listJobHistory,
  addJobHistory,
  updateJobHistory,
  deleteJobHistory
} = require('./config/db');
const {
  getNextTransNo,
  getPriceAsOf,
  listSales,
  getSaleByNo,
  createSale,
  updateSale,
  setSaleStatus,
  listSaleDetails,
  addSaleDetail,
  updateSaleDetail,
  deleteSaleDetail,
  listPayments,
  addPayment,
  listTransactionBalances,
  listCustomerBalances
} = require('./config/sales-db');
const {
  PERMISSION_MODULES,
  ALL_PERMISSIONS,
  DEFAULT_ADMIN_PERMISSIONS,
  normalizePermissions,
  getUserPermissions,
  getDashboardModules
} = require('./config/permissions');
const { hashPassword, verifyPassword } = require('./config/security');
const { emailConfigured, sendPasswordResetEmail } = require('./config/email');
const { createReportsRouter } = require('./routes/reports');
const { recordAuditLog, listAuditLogs } = require('./config/audit-db');

const app = express();
let activePort = PORT;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, '..', 'public')));

function normalizeUserPayload(payload = {}) {
  const raw = payload && typeof payload === 'object' ? payload : {};
  const nested = raw.user && typeof raw.user === 'object' ? raw.user : {};
  const source = { ...raw, ...nested };

  const firstName = source.firstName || source.first_name || '';
  const lastName = source.lastName || source.last_name || '';
  const name = source.name || source.fullName || [firstName, lastName].filter(Boolean).join(' ') || '';
  const email = source.email || source.userEmail || source.user_email || '';
  const username = source.username || source.userName || source.user_name || email || '';
  const password = source.password || source.userPassword || source.user_password || '';
  const status = source.status || 'pending';

  return {
    name: String(name || username || 'User').trim(),
    email: String(email).trim(),
    username: String(username || email || name || '').trim(),
    password: String(password),
    status: String(status).trim().toLowerCase() || 'pending'
  };
}

function toResponseShape(user) {
  if (!user) {
    return null;
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    username: user.username || user.email,
    status: user.status || 'pending',
    role: user.role || 'user',
    isBlocked: Boolean(user.isBlocked),
    permissions: getUserPermissions(user),
    createdAt: user.createdAt || user.created_at || new Date().toISOString()
  };
}

const SESSION_COOKIE = 'infoman_session';
const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

const PASSWORD_RESET_DURATION_MS = 60 * 60 * 1000;

function getSessionToken(req) {
  const cookieHeader = req.headers.cookie || '';
  const cookie = cookieHeader.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`));
  const token = cookie ? cookie.slice(SESSION_COOKIE.length + 1) : '';
  return /^[a-f\d]{64}$/i.test(token) ? token : null;
}

function sessionCookieOptions() {
  return `Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DURATION_MS / 1000}${NODE_ENV === 'production' ? '; Secure' : ''}`;
}

function tokenHash(token) {
  return createHash('sha256').update(token).digest('hex');
}

async function getAuthenticatedUser(req) {
  const token = getSessionToken(req);
  if (!token) {
    return null;
  }

  const session = await getSession(tokenHash(token));
  return session ? getUserById(session.userId) : null;
}

function requireAdminPermission(permission) {
  return async (req, res, next) => {
    try {
      const user = await getAuthenticatedUser(req);
      if (!user) {
        return res.status(401).json({ message: 'Please log in to continue.' });
      }
      if (user.isBlocked) {
        return res.status(403).json({ message: 'This account is blocked.' });
      }
      if (user.role !== 'admin') {
        return res.status(403).json({ message: 'Administrator access is required.' });
      }
      if (!getUserPermissions(user).includes(permission)) {
        return res.status(403).json({ message: 'You do not have permission to perform this action.' });
      }
      req.adminUser = user;
      return next();
    } catch (error) {
      console.error('Unable to verify administrator permission:', error.message);
      return res.status(500).json({ message: 'Unable to verify administrator permission.' });
    }
  };
}

function requireDelegatedPermission(permission) {
  return async (req, res, next) => {
    try {
      const user = await getAuthenticatedUser(req);
      if (!user) {
        return res.status(401).json({ message: 'Please log in to continue.' });
      }
      if (user.isBlocked) {
        return res.status(403).json({ message: 'This account is blocked.' });
      }
      if (user.role === 'superadmin') {
        req.permissionActor = user;
        return next();
      }
      if (user.role !== 'admin') {
        return res.status(403).json({ message: 'Administrator access is required.' });
      }
      if (!getUserPermissions(user).includes(permission)) {
        return res.status(403).json({ message: 'You do not have permission to perform this action.' });
      }
      req.permissionActor = user;
      return next();
    } catch (error) {
      console.error('Unable to verify account permission:', error.message);
      return res.status(500).json({ message: 'Unable to verify account permission.' });
    }
  };
}

function requireAuthenticatedPage(req, res, next) {
  getAuthenticatedUser(req).then((user) => {
    if (!user || user.isBlocked) {
      return res.redirect('/login');
    }
    req.pageUser = user;
    return next();
  }).catch((error) => {
    console.error('Unable to verify page access:', error.message);
    return res.status(500).send('Unable to verify page access.');
  });
}

function requireModulePage(permission, roles) {
  return (req, res, next) => {
    const user = req.pageUser;
    if (!roles.includes(user.role) || !getUserPermissions(user).includes(permission)) {
      return res.status(403).send('You do not have permission to open this module.');
    }
    return next();
  };
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

app.get('/api', (req, res) => {
  res.json({
    name: 'InfoMan',
    status: 'ok',
    environment: NODE_ENV,
    port: activePort,
    message: 'Project scaffold is ready.',
    registration: {
      endpoint: '/api/users',
      form: '/register'
    }
  });
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'homepage.html'));
});

app.get('/dashboard', requireAuthenticatedPage, (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'dashboard.html'));
});

app.get('/customers', requireAuthenticatedPage, requireModulePage('customers.view', ['admin', 'superadmin']), (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'customers.html'));
});

app.get('/departments', requireAuthenticatedPage, requireModulePage('departments.view', ['admin', 'superadmin']), (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'departments.html'));
});

app.get('/jobs', requireAuthenticatedPage, requireModulePage('jobs.view', ['admin', 'superadmin']), (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'jobs.html'));
});

app.get('/employees', requireAuthenticatedPage, requireModulePage('employees.view', ['admin', 'superadmin']), (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'employees.html'));
});

app.get('/employees/:empno', requireAuthenticatedPage, requireModulePage('employees.view', ['admin', 'superadmin']), (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'employee-profile.html'));
});

app.get('/api/employees/:empno/profile', requireDelegatedPermission('employees.view'), async (req, res) => {
  try {
    const employee = await getEmployeeByNo(req.params.empno);
    if (!employee) {
      return res.status(404).json({ message: 'Employee not found.' });
    }
    const permissions = getUserPermissions(req.permissionActor);
    const canViewJobHistory = permissions.includes('job_history.view');
    const timeline = canViewJobHistory ? await listJobHistory(employee.empno) : [];
    const currentPosition = canViewJobHistory ? (timeline[0] || null) : null;
    return res.json({
      employee,
      currentPosition,
      timeline,
      canViewJobHistory,
      permissions
    });
  } catch (error) {
    console.error('Unable to load employee profile:', error.message);
    return res.status(500).json({ message: 'Unable to load employee profile.' });
  }
});

app.get('/api/employees', requireDelegatedPermission('employees.view'), async (req, res) => {
  try {
    const search = String(req.query.search ?? req.query.q ?? '').trim();
    const rawGender = String(req.query.gender ?? '').trim().toUpperCase();
    const gender = rawGender === 'ALL' ? '' : rawGender;
    const rawStatus = String(req.query.status ?? 'Active').trim().toLowerCase();

    if (gender && !VALID_GENDERS.includes(gender)) {
      return res.status(400).json({
        message: `Invalid gender filter. Allowed values: ${VALID_GENDERS.join(', ')}.`
      });
    }

    if (!['active', 'inactive', 'all'].includes(rawStatus)) {
      return res.status(400).json({
        message: 'Invalid status filter. Allowed values: Active, Inactive, All.'
      });
    }

    const status = rawStatus === 'all' ? 'All' : rawStatus === 'inactive' ? 'Inactive' : 'Active';
    const employees = await listEmployees({ search, gender, status });

    return res.json({
      employees,
      total: employees.length,
      filters: { search, gender, status },
      genderOptions: VALID_GENDERS,
      permissions: getUserPermissions(req.permissionActor)
    });
  } catch (error) {
    console.error('Unable to load employees:', error.message);
    return res.status(500).json({ message: 'Unable to load employees.' });
  }
});

app.get('/api/employees/:empno', requireDelegatedPermission('employees.view'), async (req, res) => {
  try {
    const employee = await getEmployeeByNo(req.params.empno);
    if (!employee) {
      return res.status(404).json({ message: 'Employee not found.' });
    }
    return res.json({ employee });
  } catch (error) {
    console.error('Unable to load employee:', error.message);
    return res.status(500).json({ message: 'Unable to load employee.' });
  }
});

function isValidIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function validateEmployeeInput(body, { allowEmpNo = false } = {}) {
  const empno = allowEmpNo ? String(body?.empno ?? '').trim().toUpperCase() : '';
  const lastname = String(body?.lastname ?? '').trim();
  const firstname = String(body?.firstname ?? '').trim();
  const gender = String(body?.gender ?? '').trim().toUpperCase();
  const birthdate = String(body?.birthdate ?? '').trim();
  const hiredate = String(body?.hiredate ?? '').trim();

  if (allowEmpNo && empno && !/^[A-Z0-9]{1,5}$/.test(empno)) {
    return { error: 'Employee number must be 1 to 5 letters or numbers (for example 00064).' };
  }
  if (!lastname) {
    return { error: 'Last name is required.' };
  }
  if (lastname.length > 50) {
    return { error: 'Last name must be 50 characters or fewer.' };
  }
  if (!firstname) {
    return { error: 'First name is required.' };
  }
  if (firstname.length > 50) {
    return { error: 'First name must be 50 characters or fewer.' };
  }
  if (!VALID_GENDERS.includes(gender)) {
    return { error: `Gender must be one of: ${VALID_GENDERS.join(', ')}.` };
  }
  if (!isValidIsoDate(birthdate)) {
    return { error: 'Birth date is required in YYYY-MM-DD format.' };
  }
  if (!isValidIsoDate(hiredate)) {
    return { error: 'Hire date is required in YYYY-MM-DD format.' };
  }
  if (hiredate < birthdate) {
    return { error: 'Hire date cannot be earlier than birth date.' };
  }

app.get('/api/auth/session', async (req, res) => {
  return { data: { empno, lastname, firstname, gender, birthdate, hiredate } };
}

app.post('/api/employees', requireDelegatedPermission('employees.create'), async (req, res) => {
  const validation = validateEmployeeInput(req.body, { allowEmpNo: true });
  if (validation.error) {
    return res.status(400).json({ message: validation.error });
  }

  try {
    const employee = await createEmployee(validation.data);
    return res.status(201).json({
      message: 'Employee created successfully.',
      employee
    });
  } catch (error) {
    if (error.code === 'DUPLICATE_EMPLOYEE') {
      return res.status(409).json({ message: error.message });
    }
    console.error('Unable to create employee:', error.message);
    return res.status(500).json({ message: 'Unable to create employee.' });
  }
});

app.put('/api/employees/:empno', requireDelegatedPermission('employees.edit'), async (req, res) => {
  const validation = validateEmployeeInput(req.body, { allowEmpNo: false });
  if (validation.error) {
    return res.status(400).json({ message: validation.error });
  }

  try {
    const employee = await updateEmployee(req.params.empno, validation.data);
    if (!employee) {
      return res.status(404).json({ message: 'Employee not found.' });
    }
    return res.json({
      message: 'Employee updated successfully.',
      employee
    });
  } catch (error) {
    console.error('Unable to update employee:', error.message);
    return res.status(500).json({ message: 'Unable to update employee.' });
  }
});

app.delete('/api/employees/:empno', requireDelegatedPermission('employees.delete'), async (req, res) => {
  try {
    const existing = await getEmployeeByNo(req.params.empno);
    if (!existing) {
      return res.status(404).json({ message: 'Employee not found.' });
    }

    const rawSepDate = String(req.body?.sepdate ?? '').trim();
    if (rawSepDate) {
      if (!isValidIsoDate(rawSepDate)) {
        return res.status(400).json({ message: 'Separation date must be in YYYY-MM-DD format.' });
      }
      if (existing.hiredate && rawSepDate < existing.hiredate) {
        return res.status(400).json({ message: 'Separation date cannot be earlier than hire date.' });
      }
    }

    const employee = await setEmployeeStatus(req.params.empno, 'Inactive', rawSepDate || null);
    return res.json({
      message: 'Employee deactivated successfully.',
      employee
    });
  } catch (error) {
    console.error('Unable to deactivate employee:', error.message);
    return res.status(500).json({ message: 'Unable to deactivate employee.' });
  }
});

app.patch('/api/employees/:empno/restore', requireDelegatedPermission('employees.delete'), async (req, res) => {
  try {
    const employee = await setEmployeeStatus(req.params.empno, 'Active', null);
    if (!employee) {
      return res.status(404).json({ message: 'Employee not found.' });
    }
    return res.json({
      message: 'Employee restored successfully.',
      employee
    });
  } catch (error) {
    console.error('Unable to restore employee:', error.message);
    return res.status(500).json({ message: 'Unable to restore employee.' });
  }
});

function validateJobHistoryInput(body) {
  const jobcode = String(body?.jobcode ?? '').trim().toUpperCase();
  const deptcode = String(body?.deptcode ?? '').trim().toUpperCase();
  const effdate = String(body?.effdate ?? '').trim();
  const salary = Number(body?.salary);

  if (!/^[A-Z0-9]{2,4}$/.test(jobcode)) {
    return { error: 'Job code must be 2 to 4 letters or numbers (for example PR1 or MGR).' };
  }
  if (!/^[A-Z0-9]{2,5}$/.test(deptcode)) {
    return { error: 'Department code must be 2 to 5 letters or numbers (for example IT or BR1).' };
  }
  if (!isValidIsoDate(effdate)) {
    return { error: 'Effective date is required in YYYY-MM-DD format.' };
  }
  if (!Number.isFinite(salary) || salary < 0) {
    return { error: 'Salary must be a valid non-negative number.' };
  }

  return { data: { jobcode, deptcode, effdate, salary: Number(salary.toFixed(2)) } };
}

app.get('/api/employees/:empno/job-history', requireDelegatedPermission('job_history.view'), async (req, res) => {
  try {
    const employee = await getEmployeeByNo(req.params.empno);
    if (!employee) {
      return res.status(404).json({ message: 'Employee not found.' });
    }
    const history = await listJobHistory(employee.empno);
    return res.json({
      employee,
      history,
      total: history.length,
      permissions: getUserPermissions(req.permissionActor)
    });
  } catch (error) {
    console.error('Unable to load job history:', error.message);
    return res.status(500).json({ message: 'Unable to load job history.' });
  }
});

app.post('/api/employees/:empno/job-history', requireDelegatedPermission('job_history.create'), async (req, res) => {
  const validation = validateJobHistoryInput(req.body);
  if (validation.error) {
    return res.status(400).json({ message: validation.error });
  }

  try {
    const employee = await getEmployeeByNo(req.params.empno);
    if (!employee) {
      return res.status(404).json({ message: 'Employee not found.' });
    }
    const entry = await addJobHistory(employee.empno, validation.data);
    return res.status(201).json({
      message: 'Job history entry added successfully.',
      entry
    });
  } catch (error) {
    if (error.code === 'DUPLICATE_JOB_HISTORY') {
      return res.status(409).json({ message: error.message });
    }
    console.error('Unable to add job history entry:', error.message);
    return res.status(500).json({ message: 'Unable to add job history entry.' });
  }
});

app.put('/api/employees/:empno/job-history/:effdate', requireDelegatedPermission('job_history.edit'), async (req, res) => {
  if (!isValidIsoDate(String(req.params.effdate || '').trim())) {
    return res.status(400).json({ message: 'Effective date parameter must be in YYYY-MM-DD format.' });
  }
  const validation = validateJobHistoryInput({
    ...req.body,
    effdate: req.body?.effdate || req.params.effdate
  });
  if (validation.error) {
    return res.status(400).json({ message: validation.error });
  }

  try {
    const employee = await getEmployeeByNo(req.params.empno);
    if (!employee) {
      return res.status(404).json({ message: 'Employee not found.' });
    }
    const entry = await updateJobHistory(employee.empno, req.params.effdate, validation.data);
    if (!entry) {
      return res.status(404).json({ message: 'Job history entry not found.' });
    }
    return res.json({
      message: 'Job history entry updated successfully.',
      entry
    });
  } catch (error) {
    if (error.code === 'DUPLICATE_JOB_HISTORY') {
      return res.status(409).json({ message: error.message });
    }
    console.error('Unable to update job history entry:', error.message);
    return res.status(500).json({ message: 'Unable to update job history entry.' });
  }
});

app.delete('/api/employees/:empno/job-history/:effdate', requireDelegatedPermission('job_history.delete'), async (req, res) => {
  if (!isValidIsoDate(String(req.params.effdate || '').trim())) {
    return res.status(400).json({ message: 'Effective date parameter must be in YYYY-MM-DD format.' });
  }

  try {
    const employee = await getEmployeeByNo(req.params.empno);
    if (!employee) {
      return res.status(404).json({ message: 'Employee not found.' });
    }
    const entry = await deleteJobHistory(employee.empno, req.params.effdate);
    if (!entry) {
      return res.status(404).json({ message: 'Job history entry not found.' });
    }
    return res.json({
      message: 'Job history entry deleted successfully.',
      entry
    });
  } catch (error) {
    console.error('Unable to delete job history entry:', error.message);
    return res.status(500).json({ message: 'Unable to delete job history entry.' });
  }
});


function validateJobInput(body, { allowJobCode = false } = {}) {
  const jobcode = allowJobCode ? String(body?.jobcode ?? '').trim().toUpperCase() : '';
  const jobdesc = String(body?.jobdesc ?? '').trim();

  if (allowJobCode && jobcode && !/^[A-Z0-9]{2,4}$/.test(jobcode)) {
    return { error: 'Job code must be 2 to 4 letters or numbers (for example VP or MGR).' };
  }
  if (!jobdesc) {
    return { error: 'Job description is required.' };
  }
  if (jobdesc.length > 50) {
    return { error: 'Job description must be 50 characters or fewer.' };
  }

  return { data: { jobcode, jobdesc } };
}

app.get('/api/jobs', requireDelegatedPermission('jobs.view'), async (req, res) => {
  try {
    const search = String(req.query.search ?? req.query.q ?? '').trim();
    const rawStatus = String(req.query.status ?? 'Active').trim().toLowerCase();

    if (!['active', 'inactive', 'all'].includes(rawStatus)) {
      return res.status(400).json({
        message: 'Invalid status filter. Allowed values: Active, Inactive, All.'
      });
    }

    const status = rawStatus === 'all' ? 'All' : rawStatus === 'inactive' ? 'Inactive' : 'Active';
    const jobs = await listJobs({ search, status });

    return res.json({
      jobs,
      total: jobs.length,
      filters: { search, status },
      permissions: getUserPermissions(req.permissionActor)
    });
  } catch (error) {
    console.error('Unable to load jobs:', error.message);
    return res.status(500).json({ message: 'Unable to load jobs.' });
  }
});

app.get('/api/jobs/:jobcode', requireDelegatedPermission('jobs.view'), async (req, res) => {
  try {
    const job = await getJobByCode(req.params.jobcode);
    if (!job) {
      return res.status(404).json({ message: 'Job not found.' });
    }
    return res.json({ job });
  } catch (error) {
    console.error('Unable to load job:', error.message);
    return res.status(500).json({ message: 'Unable to load job.' });
  }
});

app.post('/api/jobs', requireDelegatedPermission('jobs.create'), async (req, res) => {
  const validation = validateJobInput(req.body, { allowJobCode: true });
  if (validation.error) {
    return res.status(400).json({ message: validation.error });
  }

  try {
    const job = await createJob(validation.data);
    return res.status(201).json({
      message: 'Job created successfully.',
      job
    });
  } catch (error) {
    if (error.code === 'DUPLICATE_JOB') {
      return res.status(409).json({ message: error.message });
    }
    console.error('Unable to create job:', error.message);
    return res.status(500).json({ message: 'Unable to create job.' });
  }
});

app.put('/api/jobs/:jobcode', requireDelegatedPermission('jobs.edit'), async (req, res) => {
  const validation = validateJobInput(req.body, { allowJobCode: false });
  if (validation.error) {
    return res.status(400).json({ message: validation.error });
  }

  try {
    const job = await updateJob(req.params.jobcode, validation.data);
    if (!job) {
      return res.status(404).json({ message: 'Job not found.' });
    }
    return res.json({
      message: 'Job updated successfully.',
      job
    });
  } catch (error) {
    console.error('Unable to update job:', error.message);
    return res.status(500).json({ message: 'Unable to update job.' });
  }
});

app.delete('/api/jobs/:jobcode', requireDelegatedPermission('jobs.delete'), async (req, res) => {
  try {
    const job = await setJobStatus(req.params.jobcode, 'Inactive');
    if (!job) {
      return res.status(404).json({ message: 'Job not found.' });
    }
    return res.json({
      message: 'Job deactivated successfully.',
      job
    });
  } catch (error) {
    console.error('Unable to deactivate job:', error.message);
    return res.status(500).json({ message: 'Unable to deactivate job.' });
  }
});

app.patch('/api/jobs/:jobcode/restore', requireDelegatedPermission('jobs.delete'), async (req, res) => {
  try {
    const job = await setJobStatus(req.params.jobcode, 'Active');
    if (!job) {
      return res.status(404).json({ message: 'Job not found.' });
    }
    return res.json({
      message: 'Job restored successfully.',
      job
    });
  } catch (error) {
    console.error('Unable to restore job:', error.message);
    return res.status(500).json({ message: 'Unable to restore job.' });
  }
});


function validateDepartmentInput(body, { allowDeptCode = false } = {}) {
  const deptcode = allowDeptCode ? String(body?.deptcode ?? '').trim().toUpperCase() : '';
  const deptname = String(body?.deptname ?? '').trim();

  if (allowDeptCode && deptcode && !/^[A-Z0-9]{2,5}$/.test(deptcode)) {
    return { error: 'Department code must be 2 to 5 letters or numbers (for example IT or HRD).' };
  }
  if (!deptname) {
    return { error: 'Department name is required.' };
  }
  if (deptname.length > 50) {
    return { error: 'Department name must be 50 characters or fewer.' };
  }

  return { data: { deptcode, deptname } };
}

app.get('/api/departments', requireDelegatedPermission('departments.view'), async (req, res) => {
  try {
    const search = String(req.query.search ?? req.query.q ?? '').trim();
    const rawStatus = String(req.query.status ?? 'Active').trim().toLowerCase();

    if (!['active', 'inactive', 'all'].includes(rawStatus)) {
      return res.status(400).json({
        message: 'Invalid status filter. Allowed values: Active, Inactive, All.'
      });
    }

    const status = rawStatus === 'all' ? 'All' : rawStatus === 'inactive' ? 'Inactive' : 'Active';
    const departments = await listDepartments({ search, status });

    return res.json({
      departments,
      total: departments.length,
      filters: { search, status },
      permissions: getUserPermissions(req.permissionActor)
    });
  } catch (error) {
    console.error('Unable to load departments:', error.message);
    return res.status(500).json({ message: 'Unable to load departments.' });
  }
});

app.get('/api/departments/:deptcode', requireDelegatedPermission('departments.view'), async (req, res) => {
  try {
    const department = await getDepartmentByCode(req.params.deptcode);
    if (!department) {
      return res.status(404).json({ message: 'Department not found.' });
    }
    return res.json({ department });
  } catch (error) {
    console.error('Unable to load department:', error.message);
    return res.status(500).json({ message: 'Unable to load department.' });
  }
});

app.post('/api/departments', requireDelegatedPermission('departments.create'), async (req, res) => {
  const validation = validateDepartmentInput(req.body, { allowDeptCode: true });
  if (validation.error) {
    return res.status(400).json({ message: validation.error });
  }

  try {
    const department = await createDepartment(validation.data);
    return res.status(201).json({
      message: 'Department created successfully.',
      department
    });
  } catch (error) {
    if (error.code === 'DUPLICATE_DEPARTMENT') {
      return res.status(409).json({ message: error.message });
    }
    console.error('Unable to create department:', error.message);
    return res.status(500).json({ message: 'Unable to create department.' });
  }
});

app.put('/api/departments/:deptcode', requireDelegatedPermission('departments.edit'), async (req, res) => {
  const validation = validateDepartmentInput(req.body, { allowDeptCode: false });
  if (validation.error) {
    return res.status(400).json({ message: validation.error });
  }

  try {
    const department = await updateDepartment(req.params.deptcode, validation.data);
    if (!department) {
      return res.status(404).json({ message: 'Department not found.' });
    }
    return res.json({
      message: 'Department updated successfully.',
      department
    });
  } catch (error) {
    console.error('Unable to update department:', error.message);
    return res.status(500).json({ message: 'Unable to update department.' });
  }
});

app.delete('/api/departments/:deptcode', requireDelegatedPermission('departments.delete'), async (req, res) => {
  try {
    const department = await setDepartmentStatus(req.params.deptcode, 'Inactive');
    if (!department) {
      return res.status(404).json({ message: 'Department not found.' });
    }
    return res.json({
      message: 'Department deactivated successfully.',
      department
    });
  } catch (error) {
    console.error('Unable to deactivate department:', error.message);
    return res.status(500).json({ message: 'Unable to deactivate department.' });
  }
});

app.patch('/api/departments/:deptcode/restore', requireDelegatedPermission('departments.delete'), async (req, res) => {
  try {
    const department = await setDepartmentStatus(req.params.deptcode, 'Active');
    if (!department) {
      return res.status(404).json({ message: 'Department not found.' });
    }
    return res.json({
      message: 'Department restored successfully.',
      department
    });
  } catch (error) {
    console.error('Unable to restore department:', error.message);
    return res.status(500).json({ message: 'Unable to restore department.' });
  }
});

app.get('/api/customers', requireDelegatedPermission('customers.view'), async (req, res) => {
  try {
    const search = String(req.query.search ?? req.query.q ?? '').trim();
    const rawPayterm = String(req.query.payterm ?? '').trim().toUpperCase();
    const payterm = rawPayterm === 'ALL' ? '' : rawPayterm;
    const rawStatus = String(req.query.status ?? 'Active').trim().toLowerCase();

    if (payterm && !VALID_PAYTERMS.includes(payterm)) {
      return res.status(400).json({
        message: `Invalid payment term filter. Allowed values: ${VALID_PAYTERMS.join(', ')}.`
      });
    }

    if (!['active', 'inactive', 'all'].includes(rawStatus)) {
      return res.status(400).json({
        message: 'Invalid status filter. Allowed values: Active, Inactive, All.'
      });
    }

    const status = rawStatus === 'all' ? 'All' : rawStatus === 'inactive' ? 'Inactive' : 'Active';
    const customers = await listCustomers({ search, payterm, status });

    return res.json({
      customers,
      total: customers.length,
      filters: { search, payterm, status },
      payterms: VALID_PAYTERMS,
      permissions: getUserPermissions(req.permissionActor)
    });
  } catch (error) {
    console.error('Unable to load customers:', error.message);
    return res.status(500).json({ message: 'Unable to load customers.' });
  }
});

function validateCustomerInput(body, { allowCustNo = false } = {}) {
  const custno = allowCustNo ? String(body?.custno ?? '').trim().toUpperCase() : '';
  const custname = String(body?.custname ?? '').trim();
  const address = String(body?.address ?? '').trim();
  const payterm = String(body?.payterm ?? '').trim().toUpperCase();

  if (allowCustNo && custno && !/^[A-Z0-9]{2,5}$/.test(custno)) {
    return { error: 'Customer number must be 2 to 5 letters or numbers (for example C0030).' };
  }
  if (!custname) {
    return { error: 'Customer name is required.' };
  }
  if (custname.length > 100) {
    return { error: 'Customer name must be 100 characters or fewer.' };
  }
  if (!address) {
    return { error: 'Customer address is required.' };
  }
  if (address.length > 255) {
    return { error: 'Customer address must be 255 characters or fewer.' };
  }
  if (!VALID_PAYTERMS.includes(payterm)) {
    return { error: `Payment term must be one of: ${VALID_PAYTERMS.join(', ')}.` };
  }

  return { data: { custno, custname, address, payterm } };
}

app.get('/api/customers/:custno', requireDelegatedPermission('customers.view'), async (req, res) => {
  try {
    const customer = await getCustomerByNo(req.params.custno);
    if (!customer) {
      return res.status(404).json({ message: 'Customer not found.' });
    }
    return res.json({ customer });
  } catch (error) {
    console.error('Unable to load customer:', error.message);
    return res.status(500).json({ message: 'Unable to load customer.' });
  }
});

app.post('/api/customers', requireDelegatedPermission('customers.create'), async (req, res) => {
  const validation = validateCustomerInput(req.body, { allowCustNo: true });
  if (validation.error) {
    return res.status(400).json({ message: validation.error });
  }

  try {
    const customer = await createCustomer(validation.data);
    return res.status(201).json({
      message: 'Customer created successfully.',
      customer
    });
  } catch (error) {
    if (error.code === 'DUPLICATE_CUSTOMER') {
      return res.status(409).json({ message: error.message });
    }
    console.error('Unable to create customer:', error.message);
    return res.status(500).json({ message: 'Unable to create customer.' });
  }
});

app.put('/api/customers/:custno', requireDelegatedPermission('customers.edit'), async (req, res) => {
  const validation = validateCustomerInput(req.body, { allowCustNo: false });
  if (validation.error) {
    return res.status(400).json({ message: validation.error });
  }

  try {
    const customer = await updateCustomer(req.params.custno, validation.data);
    if (!customer) {
      return res.status(404).json({ message: 'Customer not found.' });
    }
    return res.json({
      message: 'Customer updated successfully.',
      customer
    });
  } catch (error) {
    console.error('Unable to update customer:', error.message);
    return res.status(500).json({ message: 'Unable to update customer.' });
  }
});

app.delete('/api/customers/:custno', requireDelegatedPermission('customers.delete'), async (req, res) => {
  try {
    const customer = await setCustomerStatus(req.params.custno, 'Inactive');
    if (!customer) {
      return res.status(404).json({ message: 'Customer not found.' });
    }
    return res.json({
      message: 'Customer deactivated successfully.',
      customer
    });
  } catch (error) {
    console.error('Unable to deactivate customer:', error.message);
    return res.status(500).json({ message: 'Unable to deactivate customer.' });
  }
});

app.patch('/api/customers/:custno/restore', requireDelegatedPermission('customers.delete'), async (req, res) => {
  try {
    const customer = await setCustomerStatus(req.params.custno, 'Active');
    if (!customer) {
      return res.status(404).json({ message: 'Customer not found.' });
    }
    return res.json({
      message: 'Customer restored successfully.',
      customer
    });
  } catch (error) {
    console.error('Unable to restore customer:', error.message);
    return res.status(500).json({ message: 'Unable to restore customer.' });
  }
});

app.get('/products', requireAuthenticatedPage, requireModulePage('products.view', ['admin', 'superadmin']), (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'products.html'));
});

app.get('/api/products', requireDelegatedPermission('products.view'), async (req, res) => {
  try {
    const search = String(req.query.search ?? req.query.q ?? '').trim();
    const rawUnit = String(req.query.unit ?? '').trim().toLowerCase();
    const unit = rawUnit === 'all' ? '' : rawUnit;
    const rawStatus = String(req.query.status ?? 'Active').trim().toLowerCase();
    const asOf = String(req.query.asOf ?? '').trim();

    if (unit && !VALID_UNITS.includes(unit)) {
      return res.status(400).json({
        message: `Invalid unit filter. Allowed values: ${VALID_UNITS.join(', ')}.`
      });
    }

    if (!['active', 'inactive', 'all'].includes(rawStatus)) {
      return res.status(400).json({
        message: 'Invalid status filter. Allowed values: Active, Inactive, All.'
      });
    }

    if (asOf && !isValidIsoDate(asOf)) {
      return res.status(400).json({
        message: 'Invalid asOf date. Expected YYYY-MM-DD format.'
      });
    }

    const status = rawStatus === 'all' ? 'All' : rawStatus === 'inactive' ? 'Inactive' : 'Active';
    const products = await listProducts({ search, unit, status, asOf });

    return res.json({
      products,
      total: products.length,
      filters: { search, unit, status, asOf: asOf || new Date().toISOString().slice(0, 10) },
      units: VALID_UNITS,
      permissions: getUserPermissions(req.permissionActor)
    });
  } catch (error) {
    console.error('Unable to load products:', error.message);
    return res.status(500).json({ message: 'Unable to load products.' });
  }
});

function validateProductInput(body, { allowProdCode = false } = {}) {
  const prodcode = allowProdCode ? String(body?.prodcode ?? '').trim().toUpperCase() : '';
  const description = String(body?.description ?? '').trim();
  const unit = String(body?.unit ?? '').trim().toLowerCase();

  if (allowProdCode && prodcode && !/^[A-Z0-9]{2,6}$/.test(prodcode)) {
    return { error: 'Product code must be 2 to 6 letters or numbers (for example PD0001).' };
  }
  if (!description) {
    return { error: 'Product description is required.' };
  }
  if (description.length > 100) {
    return { error: 'Product description must be 100 characters or fewer.' };
  }
  if (!VALID_UNITS.includes(unit)) {
    return { error: `Unit must be one of: ${VALID_UNITS.join(', ')}.` };
  }

  return { data: { prodcode, description, unit } };
}

app.get('/api/products/:prodcode', requireDelegatedPermission('products.view'), async (req, res) => {
  try {
    const asOf = String(req.query.asOf ?? '').trim();
    if (asOf && !isValidIsoDate(asOf)) {
      return res.status(400).json({ message: 'Invalid asOf date. Expected YYYY-MM-DD format.' });
    }
    const product = await getProductByCode(req.params.prodcode, asOf);
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }
    return res.json({ product });
  } catch (error) {
    console.error('Unable to load product:', error.message);
    return res.status(500).json({ message: 'Unable to load product.' });
  }
});

app.post('/api/products', requireDelegatedPermission('products.create'), async (req, res) => {
  const validation = validateProductInput(req.body, { allowProdCode: true });
  if (validation.error) {
    return res.status(400).json({ message: validation.error });
  }

  try {
    const product = await createProduct(validation.data);
    return res.status(201).json({
      message: 'Product created successfully.',
      product
    });
  } catch (error) {
    if (error.code === 'DUPLICATE_PRODUCT') {
      return res.status(409).json({ message: error.message });
    }
    console.error('Unable to create product:', error.message);
    return res.status(500).json({ message: 'Unable to create product.' });
  }
});

app.put('/api/products/:prodcode', requireDelegatedPermission('products.edit'), async (req, res) => {
  const validation = validateProductInput(req.body, { allowProdCode: false });
  if (validation.error) {
    return res.status(400).json({ message: validation.error });
  }

  try {
    const product = await updateProduct(req.params.prodcode, validation.data);
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }
    return res.json({
      message: 'Product updated successfully.',
      product
    });
  } catch (error) {
    console.error('Unable to update product:', error.message);
    return res.status(500).json({ message: 'Unable to update product.' });
  }
});

app.delete('/api/products/:prodcode', requireDelegatedPermission('products.delete'), async (req, res) => {
  try {
    const product = await setProductStatus(req.params.prodcode, 'Inactive');
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }
    return res.json({
      message: 'Product deactivated successfully.',
      product
    });
  } catch (error) {
    console.error('Unable to deactivate product:', error.message);
    return res.status(500).json({ message: 'Unable to deactivate product.' });
  }
});

app.patch('/api/products/:prodcode/restore', requireDelegatedPermission('products.delete'), async (req, res) => {
  try {
    const product = await setProductStatus(req.params.prodcode, 'Active');
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }
    return res.json({
      message: 'Product restored successfully.',
      product
    });
  } catch (error) {
    console.error('Unable to restore product:', error.message);
    return res.status(500).json({ message: 'Unable to restore product.' });
  }
});

function isValidIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year
    && parsed.getUTCMonth() === month - 1
    && parsed.getUTCDate() === day;
}

function validatePriceHistoryInput(body) {
  const effdate = String(body?.effdate ?? '').trim();
  const unitprice = Number(body?.unitprice);

  if (!isValidIsoDate(effdate)) {
    return { error: 'Effective date must be a valid date in YYYY-MM-DD format.' };
  }
  if (!Number.isFinite(unitprice) || unitprice <= 0) {
    return { error: 'Unit price must be a number greater than 0.' };
  }
  return { data: { effdate, unitprice: Number(unitprice.toFixed(2)) } };
}

app.get('/api/products/:prodcode/prices', requireDelegatedPermission('prices.view'), async (req, res) => {
  try {
    const product = await getProductByCode(req.params.prodcode);
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }
    const prices = await listPriceHistory(product.prodcode);
    return res.json({
      product,
      prices,
      total: prices.length,
      permissions: getUserPermissions(req.permissionActor)
    });
  } catch (error) {
    console.error('Unable to load price history:', error.message);
    return res.status(500).json({ message: 'Unable to load price history.' });
  }
});

app.post('/api/products/:prodcode/prices', requireDelegatedPermission('prices.create'), async (req, res) => {
  const validation = validatePriceHistoryInput(req.body);
  if (validation.error) {
    return res.status(400).json({ message: validation.error });
  }

  try {
    const product = await getProductByCode(req.params.prodcode);
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }
    const price = await addPriceHistory(product.prodcode, validation.data);
    return res.status(201).json({
      message: 'Price entry added successfully.',
      price
    });
  } catch (error) {
    if (error.code === 'DUPLICATE_PRICE_ENTRY') {
      return res.status(409).json({ message: error.message });
    }
    console.error('Unable to add price entry:', error.message);
    return res.status(500).json({ message: 'Unable to add price entry.' });
  }
});

app.put('/api/products/:prodcode/prices/:effdate', requireDelegatedPermission('prices.edit'), async (req, res) => {
  const originalEffdate = String(req.params.effdate || '').trim();
  if (!isValidIsoDate(originalEffdate)) {
    return res.status(400).json({ message: 'Original effective date must be in YYYY-MM-DD format.' });
  }
  const validation = validatePriceHistoryInput(req.body);
  if (validation.error) {
    return res.status(400).json({ message: validation.error });
  }

  try {
    const product = await getProductByCode(req.params.prodcode);
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }
    const price = await updatePriceHistory(product.prodcode, originalEffdate, validation.data);
    if (!price) {
      return res.status(404).json({ message: 'Price entry not found.' });
    }
    return res.json({
      message: 'Price entry updated successfully.',
      price
    });
  } catch (error) {
    if (error.code === 'DUPLICATE_PRICE_ENTRY') {
      return res.status(409).json({ message: error.message });
    }
    console.error('Unable to update price entry:', error.message);
    return res.status(500).json({ message: 'Unable to update price entry.' });
  }
});

app.delete('/api/products/:prodcode/prices/:effdate', requireDelegatedPermission('prices.delete'), async (req, res) => {
  const targetEffdate = String(req.params.effdate || '').trim();
  if (!isValidIsoDate(targetEffdate)) {
    return res.status(400).json({ message: 'Effective date must be in YYYY-MM-DD format.' });
  }

  try {
    const product = await getProductByCode(req.params.prodcode);
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }
    const price = await deletePriceHistory(product.prodcode, targetEffdate);
    if (!price) {
      return res.status(404).json({ message: 'Price entry not found.' });
    }
    return res.json({
      message: 'Price entry deleted successfully.',
      price
    });
  } catch (error) {
    console.error('Unable to delete price entry:', error.message);
    return res.status(500).json({ message: 'Unable to delete price entry.' });
  }
});

app.get('/api/dashboard/modules', async (req, res) => {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ message: 'Please log in to continue.' });
    }
    if (user.isBlocked) {
      return res.status(403).json({ message: 'This account is blocked.' });
    }
    return res.json({
      user: toResponseShape(user),
      modules: getDashboardModules(user)
    });
  } catch (error) {
    console.error('Unable to load dashboard modules:', error.message);
    return res.status(500).json({ message: 'Unable to load dashboard modules.' });
  }
});

app.get('/health', async (req, res) => {
  const dbStatus = getDbStatus();

  res.json({
    status: 'ok',
    environment: NODE_ENV,
    port: activePort,
    database: dbStatus
  });
});

app.get('/register', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'register.html'));
});

app.get('/login', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'login.html'));
});

app.get('/forgot-password', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'forgot-password.html'));
});

app.get('/reset-password', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'reset-password.html'));
});

app.get(
  '/admin/users',
  requireAuthenticatedPage,
  requireModulePage('users.view', ['admin']),
  (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'admin-users.html'));
  }
);

app.get(
  '/superadmin/users',
  requireAuthenticatedPage,
  requireModulePage('accounts.view', ['admin', 'superadmin']),
  (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'superadmin-users.html'));
  }
);

app.get('/api/auth/session', async (req, res) => {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ authenticated: false, message: 'Not logged in.' });
    }

    return res.json({ authenticated: true, user: toResponseShape(user) });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to check session.' });
  }
});

app.post('/api/auth/password-reset/request', async (req, res) => {
  if (!emailConfigured && NODE_ENV === 'production') {
    return res.status(503).json({ message: 'Password reset email is not configured. Contact the administrator.' });
  }

  try {
    const email = String((req.body && req.body.email) || '').trim();
    if (!email) {
      return res.status(400).json({ message: 'Email is required.' });
    }

    const user = await getUserByEmail(email);
    let resetUrl = null;
    if (user) {
      const token = randomBytes(32).toString('hex');
      await createPasswordResetToken(
        tokenHash(token),
        user.id,
        new Date(Date.now() + PASSWORD_RESET_DURATION_MS)
      );
      if (emailConfigured) {
        try {
          await sendPasswordResetEmail(user.email, token);
        } catch (error) {
          await deletePasswordResetTokens(user.id);
          throw error;
        }
      } else {
        resetUrl = `/reset-password?token=${encodeURIComponent(token)}`;
      }
    }

    const payload = {
      message: resetUrl
        ? 'Password reset link is ready. Open the link below to set a new password.'
        : 'If that email is registered, a password reset link has been sent.'
    };
    if (resetUrl) {
      payload.resetUrl = resetUrl;
    }
    return res.json(payload);
  } catch (error) {
    console.error('Unable to request password reset:', error.message);
    return res.status(500).json({ message: 'Unable to send a password reset email. Please try again later.' });
  }
});

app.post('/api/auth/password-reset/confirm', async (req, res) => {
  try {
    const token = String((req.body && req.body.token) || '');
    const password = String((req.body && req.body.password) || '');
    if (!/^[a-f\d]{64}$/i.test(token)) {
      return res.status(400).json({ message: 'A valid reset token is required.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ message: 'Password must be at least 8 characters.' });
    }

    const updated = await resetPasswordWithToken(tokenHash(token), await hashPassword(password));
    if (!updated) {
      return res.status(400).json({ message: 'This reset link is invalid or has expired. Request a new one.' });
    }

    return res.json({ message: 'Password reset successfully. You can now log in.' });
  } catch (error) {
    console.error('Unable to reset password:', error.message);
    return res.status(500).json({ message: 'Unable to reset password. Please try again later.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const email = String((req.body && req.body.email) || '').trim();
    const password = String((req.body && req.body.password) || '');
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    const user = await getUserByEmail(email);
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const { matches, needsRehash } = await verifyPassword(password, user.password);
    if (!matches) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }
    if (user.isBlocked) {
      return res.status(403).json({ message: 'This account is blocked. Contact an administrator.' });
    }
    if (user.status !== 'active') {
      return res.status(403).json({ message: 'This account is pending approval.' });
    }

    if (needsRehash) {
      await updateUserPassword(user.id, await hashPassword(password));
    }

    const token = randomBytes(32).toString('hex');
    await createSession(tokenHash(token), user.id, new Date(Date.now() + SESSION_DURATION_MS));
    res.setHeader('Set-Cookie', `${SESSION_COOKIE}=${encodeURIComponent(token)}; ${sessionCookieOptions()}`);
    return res.json({ message: 'Logged in successfully.', user: toResponseShape(user) });
  } catch (error) {
    console.error('Unable to log in user:', error.message);
    return res.status(500).json({ message: 'Unable to log in.' });
  }
});

app.post('/api/auth/logout', async (req, res) => {
  try {
    const token = getSessionToken(req);
    if (token) {
      await deleteSession(tokenHash(token));
    }
    res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; ${sessionCookieOptions().replace(/Max-Age=\d+/, 'Max-Age=0')}`);
    return res.json({ message: 'Logged out successfully.' });
  } catch (error) {
    console.error('Unable to log out user:', error.message);
    return res.status(500).json({ message: 'Unable to log out.' });
  }
});

app.get(['/api/users', '/users'], requireAdminPermission('users.view'), async (req, res) => {
  try {
    const status = req.query.status ? String(req.query.status).trim().toLowerCase() : null;
    const items = await listManagedUsers(status);



    res.json({
      count: items.length,
      users: items.map(toResponseShape)
    });
  } catch (error) {
    res.status(500).json({ message: 'Unable to fetch users.', error: error.message });
  }
});


app.get(['/api/users/pending', '/users/pending'], requireAdminPermission('users.view'), async (req, res) => {
  try {
    const items = await listManagedUsers('pending');

app.get(['/api/users/pending', '/users/pending'], requireAdminPermission('users.view'), async (req, res) => {
  try {
    const items = await listManagedUsers('pending');
    res.json({
      count: items.length,
      users: items.map(toResponseShape)
    });
  } catch (error) {
    res.status(500).json({ message: 'Unable to fetch pending users.', error: error.message });
  }
});

app.get('/api/users/:id', requireAdminPermission('users.view'), async (req, res) => {
  try {
    const user = await getUserById(req.params.id);
    if (!user || String(user.role || 'user').toLowerCase() === 'superadmin') {

      return res.status(404).json({ message: 'User not found.' });
    }

    return res.json({ user: toResponseShape(user) });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to fetch user.', error: error.message });
  }
});

async function registerUser(req, res) {
  try {
    const payload = normalizeUserPayload(req.body || {});
    payload.status = 'pending';

    if (!payload.email) {
      return res.status(400).json({ message: 'Email is required.' });
    }

    if (!payload.password.trim()) {
      return res.status(400).json({ message: 'Password is required.' });
    }

    const user = await createUser(payload);

    return res.status(201).json({
      message: 'User registered successfully.',
      user: toResponseShape(user)
    });
  } catch (error) {
    const status = error.code === 'DUPLICATE_EMAIL' ? 409 : error.code === 'VALIDATION_ERROR' ? 400 : 500;
    return res.status(status).json({
      message: error.message || 'Unable to register user.',
      error: error.code || 'REGISTRATION_FAILED'
    });
  }
}

app.post(['/api/users', '/api/users/register', '/api/register', '/users/register', '/register'], registerUser);


app.get('/api/admin/users', requireAdminPermission('users.view'), async (req, res) => {
  try {
    const users = await listManagedUsers();
    return res.json({ count: users.length, users: users.map(toResponseShape) });
  } catch (error) {
    console.error('Unable to fetch managed users:', error.message);
    return res.status(500).json({ message: 'Unable to fetch users.' });
  }
});


app.post('/api/admin/users', requireAdminPermission('users.create'), async (req, res) => {
  try {
    const name = String((req.body && req.body.name) || '').trim();
    const email = String((req.body && req.body.email) || '').trim();
    const password = String((req.body && req.body.password) || '');
    if (!name || name.length > 255 || !isValidEmail(email) || email.length > 255) {
      return res.status(400).json({ message: 'Enter a valid name and email address.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ message: 'Password must be at least 8 characters.' });
    }

    const user = await createUser({ name, email, password, status: 'pending' });
    return res.status(201).json({
      message: 'User added successfully.',
      user: toResponseShape(user)
    });
  } catch (error) {
    const status = error.code === 'DUPLICATE_EMAIL' ? 409 : error.code === 'VALIDATION_ERROR' ? 400 : 500;
    if (status === 500) {
      console.error('Unable to add user:', error.message);
    }
    return res.status(status).json({ message: error.message || 'Unable to add user.' });
  }
});


app.patch('/api/admin/users/:id', requireAdminPermission('users.edit'), async (req, res) => {
  try {
    const name = String((req.body && req.body.name) || '').trim();
    const email = String((req.body && req.body.email) || '').trim();
    if (!name || name.length > 255 || !isValidEmail(email) || email.length > 255) {
      return res.status(400).json({ message: 'Enter a valid name and email address.' });
    }

    const user = await updateManagedUser(req.params.id, { name, email });
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }
    return res.json({ message: 'User updated successfully.', user: toResponseShape(user) });
  } catch (error) {
    const status = error.code === 'DUPLICATE_EMAIL' ? 409 : error.code === 'VALIDATION_ERROR' ? 400 : 500;
    if (status === 500) {
      console.error('Unable to update user:', error.message);
    }
    return res.status(status).json({ message: error.message || 'Unable to update user.' });
  }
});


app.patch('/api/admin/users/:id/block', requireAdminPermission('users.block'), async (req, res) => {
  try {
    const isBlocked = req.body && req.body.isBlocked;
    if (typeof isBlocked !== 'boolean') {
      return res.status(400).json({ message: 'isBlocked must be true or false.' });
    }
    const target = await getUserById(req.params.id);
    if (!target || String(target.role || 'user').toLowerCase() === 'superadmin') {
      return res.status(404).json({ message: 'User not found.' });
    }
    if (target.role === 'admin') {
      return res.status(400).json({ message: 'Administrator accounts cannot be blocked.' });
    }

    const user = await setUserBlocked(req.params.id, isBlocked);
    return res.json({
      message: isBlocked ? 'User blocked successfully.' : 'User unblocked successfully.',
      user: toResponseShape(user)
    });
  } catch (error) {
    console.error('Unable to change user block status:', error.message);
    return res.status(500).json({ message: 'Unable to change user block status.' });
  }
});

app.get('/api/superadmin/users', requireDelegatedPermission('accounts.view'), async (req, res) => {
  try {
    const users = await listManagedUsers();
    return res.json({
      count: users.length,
      users: users.map(toResponseShape)
    });
  } catch (error) {
    console.error('Unable to fetch Superadmin user list:', error.message);
    return res.status(500).json({ message: 'Unable to fetch users.' });
  }
});

app.patch('/api/superadmin/users/:id/approve', requireDelegatedPermission('accounts.approve'), async (req, res) => {
  try {
    const user = await approvePendingUser(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'Pending user not found.' });
    }
    return res.json({ message: 'User approved successfully.', user: toResponseShape(user) });
  } catch (error) {
    console.error('Unable to approve user:', error.message);
    return res.status(500).json({ message: 'Unable to approve user.' });
  }
});

app.patch('/api/superadmin/users/:id/role', (req, res, next) => {
  const requestedRole = String((req.body && req.body.role) || '').trim().toLowerCase();
  const requiredPermission = requestedRole === 'user' ? 'roles.remove_admin' : 'roles.assign_admin';
  return requireDelegatedPermission(requiredPermission)(req, res, next);
}, async (req, res) => {


  try {
    const role = String((req.body && req.body.role) || '').trim().toLowerCase();
    if (!['user', 'admin'].includes(role)) {
      return res.status(400).json({ message: 'Role must be user or admin.' });
    }
    const target = await getUserById(req.params.id);
    if (!target || target.role === 'superadmin') {
      return res.status(404).json({ message: 'User not found.' });
    }
    if (target.status !== 'active') {
      return res.status(400).json({ message: 'Approve the user before changing their role.' });
    }
    if (target.role === role) {
      return res.status(400).json({ message: `User already has the ${role} role.` });
    }
    const permissions = role === 'admin'
      ? req.permissionActor.role === 'superadmin'
        ? DEFAULT_ADMIN_PERMISSIONS
        : getUserPermissions(req.permissionActor)
      : [];
    const user = await setUserRole(req.params.id, role, permissions);

    if (!user) {
      return res.status(404).json({ message: 'Active user not found.' });
    }
    return res.json({
      message: role === 'admin' ? 'Administrator role assigned.' : 'Administrator role removed.',
      user: toResponseShape(user)
    });
  } catch (error) {
    console.error('Unable to change user role:', error.message);
    return res.status(500).json({ message: 'Unable to change user role.' });
  }
});


app.patch('/api/superadmin/users/:id/block', requireDelegatedPermission('accounts.block'), async (req, res) => {
  try {
    const isBlocked = req.body && req.body.isBlocked;
    if (typeof isBlocked !== 'boolean') {
      return res.status(400).json({ message: 'isBlocked must be true or false.' });
    }
    const target = await getUserById(req.params.id);
    if (!target || target.role === 'superadmin') {
      return res.status(404).json({ message: 'User not found.' });
    }
    const user = await setUserBlocked(req.params.id, isBlocked);
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }
    return res.json({
      message: isBlocked ? 'User blocked successfully.' : 'User unblocked successfully.',
      user: toResponseShape(user)
    });
  } catch (error) {
    console.error('Unable to change user block status:', error.message);
    return res.status(500).json({ message: 'Unable to change user block status.' });
  }
});

app.patch('/api/users/:id/status', requireDelegatedPermission('accounts.approve'), async (req, res) => {
  try {
    const requestedStatus = req.body && req.body.status ? String(req.body.status).trim().toLowerCase() : 'pending';
    if (requestedStatus !== 'active') {
      return res.status(400).json({ message: 'Superadmins can approve pending accounts by setting status to active.' });
    }
    const user = await approvePendingUser(req.params.id);

    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    return res.json({
      message: 'User status updated successfully.',
      user: toResponseShape(user)
    });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to update user status.', error: error.message });
  }
});

app.get('/api/users/:id/permissions', requireDelegatedPermission('rights.manage'), async (req, res) => {
  try {
    const target = await getUserById(req.params.id);
    if (!target || target.role !== 'admin') {
      return res.status(404).json({ message: 'Administrator not found.' });
    }
    if (req.permissionActor.role !== 'superadmin' && String(req.permissionActor.id) === String(target.id)) {
      return res.status(403).json({ message: 'You cannot change your own rights.' });
    }

    return res.json({
      user: toResponseShape(target),
      modules: PERMISSION_MODULES,
      assignablePermissions: req.permissionActor.role === 'superadmin'
        ? ALL_PERMISSIONS
        : getUserPermissions(req.permissionActor)
    });
  } catch (error) {
    console.error('Unable to fetch administrator rights:', error.message);
    return res.status(500).json({ message: 'Unable to fetch administrator rights.' });
  }
});

app.put('/api/users/:id/permissions', requireDelegatedPermission('rights.manage'), async (req, res) => {
  try {
    const requestedPermissions = req.body && req.body.permissions;
    if (!Array.isArray(requestedPermissions)) {
      return res.status(400).json({ message: 'Permissions must be an array.' });
    }
    const normalizedRequested = normalizePermissions(requestedPermissions);
    if (
      normalizedRequested.length !== requestedPermissions.length
      || new Set(requestedPermissions).size !== requestedPermissions.length
    ) {
      return res.status(400).json({ message: 'Permissions contain an unknown or duplicate action.' });
    }

    const target = await getUserById(req.params.id);
    if (!target || target.role !== 'admin') {
      return res.status(404).json({ message: 'Administrator not found.' });
    }
    const actor = req.permissionActor;
    if (actor.role !== 'superadmin' && String(actor.id) === String(target.id)) {
      return res.status(403).json({ message: 'You cannot change your own rights.' });
    }

    const assignable = actor.role === 'superadmin' ? ALL_PERMISSIONS : getUserPermissions(actor);
    if (normalizedRequested.some((permission) => !assignable.includes(permission))) {
      return res.status(403).json({ message: 'You cannot assign rights you do not have.' });
    }
    const beforePermissions = getUserPermissions(target);
    const inherited = beforePermissions.filter((permission) => !assignable.includes(permission));
    const permissions = [...new Set([...inherited, ...normalizedRequested])];
    const user = await setUserPermissions(target.id, permissions);
    if (!user) {
      return res.status(404).json({ message: 'Administrator not found.' });
    }
    await recordAuditLog({
      tableName: 'user_permissions',
      action: 'EDIT',
      recordKey: String(target.id),
      oldValues: { permissions: beforePermissions },
      newValues: { permissions: getUserPermissions(user) },
      actionBy: actor.email
    });
    return res.json({
      message: 'Administrator rights updated successfully.',
      user: toResponseShape(user)
    });
  } catch (error) {
    console.error('Unable to update administrator rights:', error.message);
    return res.status(500).json({ message: 'Unable to update administrator rights.' });
  }
});

app.get('/sales', requireAuthenticatedPage, requireModulePage('sales.view', ['admin', 'superadmin']), (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'sales.html'));
});

app.get('/api/sales/next-number', requireDelegatedPermission('sales.create'), async (req, res) => {
  try {
    const transno = await getNextTransNo();
    return res.json({ transno });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to generate next transaction number.', error: error.message });
  }
});

app.get('/api/sales', requireDelegatedPermission('sales.view'), async (req, res) => {
  try {
    const sales = await listSales({
      search: req.query.search,
      status: req.query.status
    });
    return res.json({ sales });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to load sales.', error: error.message });
  }
});

app.get('/api/sales/:transno', requireDelegatedPermission('sales.view'), async (req, res) => {
  try {
    const sale = await getSaleByNo(req.params.transno);
    if (!sale) {
      return res.status(404).json({ message: 'Sale transaction not found.' });
    }
    return res.json({ sale });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to load sale transaction.', error: error.message });
  }
});

app.post('/api/sales', requireDelegatedPermission('sales.create'), async (req, res) => {
  try {
    const sale = await createSale(req.body || {});
    await recordAuditLog({
      tableName: 'sales',
      action: 'ADD',
      recordKey: sale.transno,
      newValues: sale,
      actionBy: req.permissionActor.email
    });
    return res.status(201).json({
      message: 'Sale created successfully.',
      sale
    });
  } catch (error) {
    if (error.code === 'INVALID_SALE') {
      return res.status(400).json({ message: error.message });
    }
    return res.status(500).json({ message: 'Unable to create sale.', error: error.message });
  }
});

app.patch('/api/sales/:transno', requireDelegatedPermission('sales.edit'), async (req, res) => {
  try {
    const before = await getSaleByNo(req.params.transno);
    const sale = await updateSale(req.params.transno, req.body || {});
    if (!sale) {
      return res.status(404).json({ message: 'Sale transaction not found.' });
    }
    await recordAuditLog({
      tableName: 'sales',
      action: 'EDIT',
      recordKey: sale.transno,
      oldValues: before,
      newValues: sale,
      actionBy: req.permissionActor.email
    });
    return res.json({
      message: 'Sale updated successfully.',
      sale
    });
  } catch (error) {
    if (error.code === 'INVALID_SALE') {
      return res.status(400).json({ message: error.message });
    }
    return res.status(500).json({ message: 'Unable to update sale.', error: error.message });
  }
});

app.delete('/api/sales/:transno', requireDelegatedPermission('sales.delete'), async (req, res) => {
  try {
    const before = await getSaleByNo(req.params.transno);
    const sale = await setSaleStatus(req.params.transno, 'Deleted');
    if (!sale) {
      return res.status(404).json({ message: 'Sale transaction not found.' });
    }
    await recordAuditLog({
      tableName: 'sales',
      action: 'DELETE',
      recordKey: sale.transno,
      oldValues: before,
      newValues: sale,
      actionBy: req.permissionActor.email
    });
    return res.json({
      message: `Sale ${sale.transno} moved to Deleted.`,
      sale
    });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to delete sale.', error: error.message });
  }
});

app.patch('/api/sales/:transno/restore', requireDelegatedPermission('sales.delete'), async (req, res) => {
  try {
    const before = await getSaleByNo(req.params.transno);
    const sale = await setSaleStatus(req.params.transno, 'Active');
    if (!sale) {
      return res.status(404).json({ message: 'Sale transaction not found.' });
    }
    await recordAuditLog({
      tableName: 'sales',
      action: 'RESTORE',
      recordKey: sale.transno,
      oldValues: before,
      newValues: sale,
      actionBy: req.permissionActor.email
    });
    return res.json({
      message: `Sale ${sale.transno} restored to Active.`,
      sale
    });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to restore sale.', error: error.message });
  }
});

app.get('/api/products/:prodcode/price-as-of', requireDelegatedPermission('sales_details.view'), async (req, res) => {
  try {
    const price = await getPriceAsOf(req.params.prodcode, req.query.date);
    if (!price) {
      return res.status(404).json({ message: 'No price history found for this product on or before the selected date.' });
    }
    return res.json({ price });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to resolve product price.', error: error.message });
  }
});

app.get('/api/sales/:transno/details', requireDelegatedPermission('sales_details.view'), async (req, res) => {
  try {
    const data = await listSaleDetails(req.params.transno);
    if (!data) {
      return res.status(404).json({ message: 'Sale transaction not found.' });
    }
    return res.json(data);
  } catch (error) {
    return res.status(500).json({ message: 'Unable to load sale details.', error: error.message });
  }
});

app.post('/api/sales/:transno/details', requireDelegatedPermission('sales_details.create'), async (req, res) => {
  try {
    const result = await addSaleDetail(req.params.transno, req.body || {});
    await recordAuditLog({
      tableName: 'salesdetail',
      action: 'ADD',
      recordKey: `${result.detail.transno}:${result.detail.prodcode}`,
      newValues: result.detail,
      actionBy: req.permissionActor.email
    });
    return res.status(201).json({
      message: 'Line item added successfully.',
      detail: result.detail,
      saleTotal: result.saleTotal
    });
  } catch (error) {
    if (error.code === 'NOT_FOUND') {
      return res.status(404).json({ message: error.message });
    }
    if (error.code === 'DUPLICATE_DETAIL') {
      return res.status(409).json({ message: error.message });
    }
    if (error.code === 'INVALID_DETAIL') {
      return res.status(400).json({ message: error.message });
    }
    return res.status(500).json({ message: 'Unable to add line item.', error: error.message });
  }
});

app.patch('/api/sales/:transno/details/:prodcode', requireDelegatedPermission('sales_details.edit'), async (req, res) => {
  try {
    const result = await updateSaleDetail(req.params.transno, req.params.prodcode, req.body || {});
    if (!result) {
      return res.status(404).json({ message: 'Line item not found.' });
    }
    await recordAuditLog({
      tableName: 'salesdetail',
      action: 'EDIT',
      recordKey: `${result.detail.transno}:${result.detail.prodcode}`,
      newValues: result.detail,
      actionBy: req.permissionActor.email
    });
    return res.json({
      message: 'Line item updated successfully.',
      detail: result.detail,
      saleTotal: result.saleTotal
    });
  } catch (error) {
    if (error.code === 'NOT_FOUND') {
      return res.status(404).json({ message: error.message });
    }
    if (error.code === 'INVALID_DETAIL') {
      return res.status(400).json({ message: error.message });
    }
    return res.status(500).json({ message: 'Unable to update line item.', error: error.message });
  }
});

app.delete('/api/sales/:transno/details/:prodcode', requireDelegatedPermission('sales_details.delete'), async (req, res) => {
  try {
    const result = await deleteSaleDetail(req.params.transno, req.params.prodcode);
    if (!result) {
      return res.status(404).json({ message: 'Line item not found.' });
    }
    await recordAuditLog({
      tableName: 'salesdetail',
      action: 'DELETE',
      recordKey: `${result.deleted.transno}:${result.deleted.prodcode}`,
      oldValues: result.deleted,
      actionBy: req.permissionActor.email
    });
    return res.json({
      message: 'Line item deleted successfully.',
      deleted: result.deleted,
      saleTotal: result.saleTotal
    });
  } catch (error) {
    if (error.code === 'NOT_FOUND') {
      return res.status(404).json({ message: error.message });
    }
    if (error.code === 'INVALID_DETAIL') {
      return res.status(400).json({ message: error.message });
    }
    return res.status(500).json({ message: 'Unable to delete line item.', error: error.message });
  }
});

app.get('/api/sales/:transno/payments', requireDelegatedPermission('sales.view'), async (req, res) => {
  try {
    const data = await listPayments(req.params.transno);
    if (!data) {
      return res.status(404).json({ message: 'Sale transaction not found.' });
    }
    return res.json(data);
  } catch (error) {
    return res.status(500).json({ message: 'Unable to load payments.', error: error.message });
  }
});

app.post('/api/sales/:transno/payments', requireDelegatedPermission('sales.edit'), async (req, res) => {
  try {
    const result = await addPayment(req.params.transno, req.body || {});
    await recordAuditLog({
      tableName: 'payment',
      action: 'ADD',
      recordKey: result.payment.orno,
      newValues: result.payment,
      actionBy: req.permissionActor.email
    });
    return res.status(201).json({
      message: 'Payment recorded successfully.',
      payment: result.payment,
      saleTotal: result.saleTotal,
      totalPaid: result.totalPaid,
      balance: result.balance
    });
  } catch (error) {
    if (error.code === 'NOT_FOUND') {
      return res.status(404).json({ message: error.message });
    }
    if (error.code === 'INVALID_PAYMENT') {
      return res.status(400).json({ message: error.message });
    }
    return res.status(500).json({ message: 'Unable to record payment.', error: error.message });
  }
});

app.get('/api/balances/transactions', requireDelegatedPermission('sales.view'), async (req, res) => {
  try {
    const transactions = await listTransactionBalances({
      search: req.query.search,
      custno: req.query.custno,
      status: req.query.status || 'Active'
    });
    return res.json({ transactions });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to load transaction balances.', error: error.message });
  }
});

app.get('/api/balances/customers', requireDelegatedPermission('sales.view'), async (req, res) => {
  try {
    const customers = await listCustomerBalances({ search: req.query.search });
    return res.json({ customers });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to load customer balances.', error: error.message });
  }
});

app.use(createReportsRouter({
  requireAuthenticatedPage,
  requireDelegatedPermission,
  getUserPermissions
}));

app.get('/audit-logs', requireAuthenticatedPage, requireModulePage('audit_logs.view', ['superadmin']), (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'audit-logs.html'));
});

app.get('/api/audit-logs', async (req, res) => {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ message: 'Please log in to continue.' });
    }
    if (user.isBlocked || user.role !== 'superadmin') {
      return res.status(403).json({ message: 'Superadmin access is required to view audit logs.' });
    }
    const logs = await listAuditLogs({
      tableName: req.query.tableName,
      action: req.query.action,
      search: req.query.search
    });
    return res.json({ logs });
  } catch (error) {
    return res.status(500).json({ message: 'Unable to load audit logs.', error: error.message });
  }
});

async function startServer() {
  await connectDatabase();

  return new Promise((resolve, reject) => {
    const tryListen = (port) => {
      const server = app.listen(port, () => {
        activePort = port;
        console.log(`Server running on http://localhost:${port}`);
        resolve(server);
      });

      server.on('error', (error) => {
        if (error.code === 'EADDRINUSE') {
          const nextPort = port + 1;
          if (nextPort <= port + 20) {
            console.warn(`Port ${port} is unavailable. Retrying on ${nextPort}.`);
            tryListen(nextPort);
            return;
          }
        }

        reject(error);
      });
    };

    tryListen(PORT);
  });
}

module.exports = {
  app,
  startServer,
  getServerPort: () => activePort

};
