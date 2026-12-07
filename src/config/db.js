const { Pool } = require('pg');
const {
  DATABASE_URL,
  DB_SSL,
  DB_HOST,
  DB_PORT,
  DB_NAME,
  DB_USER,
  DB_PASSWORD,
  DB_SSL,
  NODE_ENV,
  ADMIN_EMAIL,
  ADMIN_PASSWORD,
  SUPERADMIN_EMAIL,
  SUPERADMIN_PASSWORD
} = require('./env');
const { hashPassword } = require('./security');
const {
  DEFAULT_ADMIN_PERMISSIONS,
  normalizePermissions
} = require('./permissions');

const pool = new Pool({
  host: DB_HOST,
  port: DB_PORT,
  database: DB_NAME,
  user: DB_USER,
  password: DB_PASSWORD,
  ssl: DB_SSL || NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000
});
const {
  VALID_PAYTERMS,
  DEFAULT_CUSTOMERS
} = require('./customers-seed');
const {
  VALID_UNITS,
  DEFAULT_PRODUCTS
} = require('./products-seed');
const {
  DEFAULT_PRICE_HISTORY
} = require('./price-history-seed');
const {
  DEFAULT_DEPARTMENTS
} = require('./departments-seed');
const {
  DEFAULT_JOBS
} = require('./jobs-seed');
const {
  VALID_GENDERS,
  DEFAULT_EMPLOYEES
} = require('./employees-seed');
const {
  DEFAULT_JOB_HISTORY
} = require('./job-history-seed');

const useSsl = Boolean(
  DB_SSL
  || NODE_ENV === 'production'
  || (DATABASE_URL && /supabase|sslmode=require/i.test(DATABASE_URL))
  || /supabase/i.test(DB_HOST)
);

const poolConfig = DATABASE_URL
  ? {
      connectionString: DATABASE_URL,
      ssl: useSsl ? { rejectUnauthorized: false } : false,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000
    }
  : {
      host: DB_HOST,
      port: DB_PORT,
      database: DB_NAME,
      user: DB_USER,
      password: DB_PASSWORD,
      ssl: useSsl ? { rejectUnauthorized: false } : false,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000
    };

const pool = new Pool(poolConfig);

let dbStatus = 'disconnected';
let dbError = null;
let inMemoryUsers = [];
const inMemorySessions = new Map();

const inMemoryPasswordResets = new Map();

const inMemoryPasswordResets = new Map();
const inMemoryCustomers = DEFAULT_CUSTOMERS.map((customer) => ({
  ...customer,
  stamp: new Date().toISOString()
}));
const inMemoryProducts = DEFAULT_PRODUCTS.map((product) => ({
  ...product,
  stamp: new Date().toISOString()
}));
const inMemoryPriceHistory = DEFAULT_PRICE_HISTORY.map((entry) => ({
  ...entry
}));
const inMemoryDepartments = DEFAULT_DEPARTMENTS.map((department) => ({
  ...department,
  stamp: new Date().toISOString()
}));
const inMemoryJobs = DEFAULT_JOBS.map((job) => ({
  ...job,
  stamp: new Date().toISOString()
}));
const inMemoryEmployees = DEFAULT_EMPLOYEES.map((employee) => ({
  ...employee,
  stamp: new Date().toISOString()
}));
const inMemoryJobHistory = DEFAULT_JOB_HISTORY.map((entry) => ({
  ...entry
}));
let nextUserId = 1;

async function initializeDatabase() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) NOT NULL UNIQUE,
        username VARCHAR(255),
        password VARCHAR(255) NOT NULL,
        status VARCHAR(30) NOT NULL DEFAULT 'pending',
        role VARCHAR(30) NOT NULL DEFAULT 'user',
        is_blocked BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);
    await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(30) NOT NULL DEFAULT 'user'");
    await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS is_blocked BOOLEAN NOT NULL DEFAULT FALSE');

    await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS permissions JSONB');

    await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS permissions JSONB');
    await pool.query(`
      CREATE TABLE IF NOT EXISTS user_sessions (
        token_hash CHAR(64) PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at TIMESTAMP WITH TIME ZONE NOT NULL
      );
    `);
    await pool.query(`
      CREATE INDEX IF NOT EXISTS user_sessions_expires_at_idx
      ON user_sessions (expires_at);
    `);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS password_reset_tokens (
        token_hash CHAR(64) PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at TIMESTAMP WITH TIME ZONE NOT NULL
      );
    `);
    await pool.query(`
      CREATE INDEX IF NOT EXISTS password_reset_tokens_expires_at_idx
      ON password_reset_tokens (expires_at);
    `);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS customer (
        custno VARCHAR(5) NOT NULL PRIMARY KEY,
        custname VARCHAR(100),
        address VARCHAR(255),
        payterm VARCHAR(3) CHECK (payterm IN ('COD', '30D', '45D')),
        status VARCHAR(20) NOT NULL DEFAULT 'Active',
        stamp TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);
    await pool.query("ALTER TABLE customer ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'Active'");
    await pool.query('ALTER TABLE customer ADD COLUMN IF NOT EXISTS stamp TIMESTAMP WITH TIME ZONE DEFAULT NOW()');
    const customerCountResult = await pool.query('SELECT COUNT(*)::int AS count FROM customer');
    if (customerCountResult.rows[0]?.count === 0) {
      for (const customer of DEFAULT_CUSTOMERS) {
        await pool.query(
          `INSERT INTO customer (custno, custname, address, payterm, status)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (custno) DO NOTHING`,
          [customer.custno, customer.custname, customer.address, customer.payterm, customer.status]
        );
      }
    }
    await pool.query(`
      CREATE TABLE IF NOT EXISTS product (
        prodcode VARCHAR(6) NOT NULL PRIMARY KEY,
        description VARCHAR(100),
        unit VARCHAR(3) CHECK (unit IN ('pc', 'ea', 'mtr', 'pkg', 'ltr')),
        status VARCHAR(20) NOT NULL DEFAULT 'Active',
        stamp TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);
    await pool.query("ALTER TABLE product ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'Active'");
    await pool.query('ALTER TABLE product ADD COLUMN IF NOT EXISTS stamp TIMESTAMP WITH TIME ZONE DEFAULT NOW()');
    const productCountResult = await pool.query('SELECT COUNT(*)::int AS count FROM product');
    if (productCountResult.rows[0]?.count === 0) {
      for (const product of DEFAULT_PRODUCTS) {
        await pool.query(
          `INSERT INTO product (prodcode, description, unit, status)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (prodcode) DO NOTHING`,
          [product.prodcode, product.description, product.unit, product.status]
        );
      }
    }
    await pool.query(`
      CREATE TABLE IF NOT EXISTS pricehist (
        effdate DATE NOT NULL,
        prodcode VARCHAR(6) NOT NULL REFERENCES product(prodcode),
        unitprice DECIMAL(10,2) NOT NULL CHECK (unitprice > 0),
        PRIMARY KEY (effdate, prodcode)
      );
    `);
    const priceCountResult = await pool.query('SELECT COUNT(*)::int AS count FROM pricehist');
    if (priceCountResult.rows[0]?.count === 0) {
      for (const entry of DEFAULT_PRICE_HISTORY) {
        await pool.query(
          `INSERT INTO pricehist (effdate, prodcode, unitprice)
           VALUES ($1, $2, $3)
           ON CONFLICT (effdate, prodcode) DO NOTHING`,
          [entry.effdate, entry.prodcode, entry.unitprice]
        );
      }
    }
    await pool.query(`
      CREATE TABLE IF NOT EXISTS department (
        deptcode VARCHAR(5) NOT NULL PRIMARY KEY,
        deptname VARCHAR(50) NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'Active',
        stamp TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);
    await pool.query("ALTER TABLE department ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'Active'");
    await pool.query('ALTER TABLE department ADD COLUMN IF NOT EXISTS stamp TIMESTAMP WITH TIME ZONE DEFAULT NOW()');
    const departmentCountResult = await pool.query('SELECT COUNT(*)::int AS count FROM department');
    if (departmentCountResult.rows[0]?.count === 0) {
      for (const department of DEFAULT_DEPARTMENTS) {
        await pool.query(
          `INSERT INTO department (deptcode, deptname, status)
           VALUES ($1, $2, $3)
           ON CONFLICT (deptcode) DO NOTHING`,
          [department.deptcode, department.deptname, department.status]
        );
      }
    }

    await pool.query(`
      CREATE TABLE IF NOT EXISTS job (
        jobcode VARCHAR(4) NOT NULL PRIMARY KEY,
        jobdesc VARCHAR(50) NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'Active',
        stamp TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);
    await pool.query("ALTER TABLE job ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'Active'");
    await pool.query('ALTER TABLE job ADD COLUMN IF NOT EXISTS stamp TIMESTAMP WITH TIME ZONE DEFAULT NOW()');
    const jobCountResult = await pool.query('SELECT COUNT(*)::int AS count FROM job');
    if (jobCountResult.rows[0]?.count === 0) {
      for (const job of DEFAULT_JOBS) {
        await pool.query(
          `INSERT INTO job (jobcode, jobdesc, status)
           VALUES ($1, $2, $3)
           ON CONFLICT (jobcode) DO NOTHING`,
          [job.jobcode, job.jobdesc, job.status]
        );
      }
    }

    await pool.query(`
      CREATE TABLE IF NOT EXISTS employee (
        empno VARCHAR(5) NOT NULL PRIMARY KEY,
        lastname VARCHAR(50) NOT NULL,
        firstname VARCHAR(50) NOT NULL,
        gender CHAR(1),
        birthdate DATE,
        hiredate DATE,
        sepdate DATE,
        status VARCHAR(20) NOT NULL DEFAULT 'Active',
        stamp TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);
    await pool.query("ALTER TABLE employee ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'Active'");
    await pool.query('ALTER TABLE employee ADD COLUMN IF NOT EXISTS stamp TIMESTAMP WITH TIME ZONE DEFAULT NOW()');
    const employeeCountResult = await pool.query('SELECT COUNT(*)::int AS count FROM employee');
    if (employeeCountResult.rows[0]?.count === 0) {
      for (const emp of DEFAULT_EMPLOYEES) {
        await pool.query(
          `INSERT INTO employee (empno, lastname, firstname, gender, birthdate, hiredate, sepdate, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT (empno) DO NOTHING`,
          [emp.empno, emp.lastname, emp.firstname, emp.gender, emp.birthdate, emp.hiredate, emp.sepdate, emp.status]
        );
      }
    }

    await pool.query(`
      CREATE TABLE IF NOT EXISTS jobhistory (
        empno VARCHAR(5) NOT NULL,
        jobcode VARCHAR(4) NOT NULL,
        effdate DATE NOT NULL,
        salary NUMERIC(10, 2) NOT NULL CHECK (salary >= 0),
        deptcode VARCHAR(5) NOT NULL,
        PRIMARY KEY (empno, jobcode, effdate)
      );
    `);
    const jobHistoryCountResult = await pool.query('SELECT COUNT(*)::int AS count FROM jobhistory');
    if (jobHistoryCountResult.rows[0]?.count === 0) {
      for (const entry of DEFAULT_JOB_HISTORY) {
        await pool.query(
          `INSERT INTO jobhistory (empno, jobcode, effdate, salary, deptcode)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (empno, jobcode, effdate) DO NOTHING`,
          [entry.empno, entry.jobcode, entry.effdate, entry.salary, entry.deptcode]
        );
      }
    }

    dbStatus = 'connected';
    dbError = null;
    return true;
  } catch (error) {
    dbStatus = 'error';
    dbError = error.message;
    console.warn('Database initialization failed. Using in-memory fallback for user registration:', error.message);
    return false;
  }
}

async function connectDatabase() {
  if (
    ADMIN_EMAIL && SUPERADMIN_EMAIL
    && ADMIN_EMAIL.trim().toLowerCase() === SUPERADMIN_EMAIL.trim().toLowerCase()
  ) {
    throw new Error('ADMIN_EMAIL and SUPERADMIN_EMAIL must be different accounts.');
  }

  try {
    await pool.query('SELECT 1');
    const initialized = await initializeDatabase();
    if (!initialized) {
      await ensureAdminUser(ADMIN_EMAIL, ADMIN_PASSWORD);
      await ensureSuperAdminUser(SUPERADMIN_EMAIL, SUPERADMIN_PASSWORD);
      return false;
    }

    await ensureAdminUser(ADMIN_EMAIL, ADMIN_PASSWORD);
    await ensureSuperAdminUser(SUPERADMIN_EMAIL, SUPERADMIN_PASSWORD);
    console.log('Database connected successfully.');
    return true;
  } catch (error) {
    dbStatus = 'error';
    dbError = error.message;
    console.warn('Database connection failed. Please ensure PostgreSQL is running and environment values are correct.');
    console.warn(error.message);
    try {
      await ensureAdminUser(ADMIN_EMAIL, ADMIN_PASSWORD);
      await ensureSuperAdminUser(SUPERADMIN_EMAIL, SUPERADMIN_PASSWORD);
    } catch (adminError) {
      console.error('Unable to initialize configured privileged accounts:', adminError.message);
    }
    return false;
  }
}

pool.on('error', (error) => {
  dbStatus = 'error';
  dbError = error.message;
  console.error('Unexpected database error:', error.message);
});

function getDbStatus() {
  return {
    state: dbStatus,
    error: dbError || (dbStatus === 'error' ? 'Database connection failed.' : null)
  };
}

function userRowToRecord(row) {
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    name: row.name,
    email: row.email,
    username: row.username || row.email,
    password: row.password,
    status: row.status || 'pending',
    role: row.role || 'user',
    isBlocked: Boolean(row.is_blocked),
    permissions: row.permissions,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString()
  };
}

async function listUsers(statusFilter) {
  if (dbStatus !== 'connected') {
    const records = statusFilter
      ? inMemoryUsers.filter((user) => user.status === statusFilter)
      : [...inMemoryUsers];
    return records.map((user) => ({ ...user })).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  try {
    let query = 'SELECT * FROM users';
    const params = [];

    if (statusFilter) {
      query += ' WHERE status = $1';
      params.push(statusFilter);
    }

    query += ' ORDER BY created_at DESC';

    const result = await pool.query(query, params);
    return result.rows.map(userRowToRecord);
  } catch (error) {
    console.warn('Unable to read users from database. Falling back to in-memory store.', error.message);
    const records = statusFilter
      ? inMemoryUsers.filter((user) => user.status === statusFilter)
      : [...inMemoryUsers];
    return records.map((user) => ({ ...user }));
  }
}

async function listManagedUsers(statusFilter) {
  if (dbStatus !== 'connected') {
    return inMemoryUsers
      .filter((user) => String(user.role || 'user').toLowerCase() !== 'superadmin')
      .filter((user) => !statusFilter || user.status === statusFilter)
      .map((user) => ({ ...user }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  const params = [];
  let query = "SELECT * FROM users WHERE LOWER(COALESCE(role, 'user')) <> 'superadmin'";
  if (statusFilter) {
    params.push(statusFilter);
    query += ' AND status = $1';
  }
  query += ' ORDER BY created_at DESC';

  const result = await pool.query(query, params);
  return result.rows.map(userRowToRecord);
}

async function getUserById(userId) {
  if (dbStatus !== 'connected') {
    const user = inMemoryUsers.find((item) => String(item.id) === String(userId));
    return user ? { ...user } : null;
  }

  try {
    const result = await pool.query('SELECT * FROM users WHERE id = $1', [userId]);
    return result.rows[0] ? userRowToRecord(result.rows[0]) : null;
  } catch (error) {
    console.warn('Unable to read user from database. Falling back to in-memory store.', error.message);
    const user = inMemoryUsers.find((item) => String(item.id) === String(userId));
    return user ? { ...user } : null;
  }
}

async function getUserByEmail(email) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (dbStatus !== 'connected') {
    const user = inMemoryUsers.find((item) => item.email.toLowerCase() === normalizedEmail);
    return user ? { ...user } : null;
  }

  try {
    const result = await pool.query('SELECT * FROM users WHERE LOWER(email) = $1', [normalizedEmail]);
    return result.rows[0] ? userRowToRecord(result.rows[0]) : null;
  } catch (error) {
    console.warn('Unable to find user in database. Checking in-memory store.', error.message);
    const user = inMemoryUsers.find((item) => item.email.toLowerCase() === normalizedEmail);
    return user ? { ...user } : null;
  }
}

async function createUser(rawUser) {
  const name = String(rawUser.name || rawUser.fullName || rawUser.username || 'User').trim();
  const email = String(rawUser.email || rawUser.userEmail || '').trim();
  const username = String(rawUser.username || rawUser.userName || email || name).trim();
  const password = String(rawUser.password || rawUser.userPassword || '');
  const status = String(rawUser.status || 'pending').trim().toLowerCase() || 'pending';

  if (!email) {
    const error = new Error('Email is required.');
    error.code = 'VALIDATION_ERROR';
    throw error;
  }

  if (!password.trim()) {
    const error = new Error('Password is required.');
    error.code = 'VALIDATION_ERROR';
    throw error;
  }

  const passwordHash = await hashPassword(password);

  if (dbStatus === 'connected') {
    try {
      const duplicate = await pool.query('SELECT 1 FROM users WHERE LOWER(email) = LOWER($1)', [email]);
      if (duplicate.rowCount) {
        const duplicateError = new Error('A user with this email already exists.');
        duplicateError.code = 'DUPLICATE_EMAIL';
        throw duplicateError;
      }

      const result = await pool.query(
        `INSERT INTO users (name, email, username, password, status, role, is_blocked, permissions)
         VALUES ($1, $2, $3, $4, $5, 'user', FALSE, '[]'::jsonb)
         RETURNING *;`,
        [name, email, username, passwordHash, status]
      );
      return userRowToRecord(result.rows[0]);
    } catch (error) {
      if (error.code === '23505') {
        const duplicateError = new Error('A user with this email already exists.');
        duplicateError.code = 'DUPLICATE_EMAIL';
        throw duplicateError;
      }

      console.warn('Database insert failed. Falling back to in-memory store.', error.message);
    }
  }

  const duplicateUser = inMemoryUsers.find((entry) => entry.email.toLowerCase() === email.toLowerCase());
  if (duplicateUser) {
    const duplicateError = new Error('A user with this email already exists.');
    duplicateError.code = 'DUPLICATE_EMAIL';
    throw duplicateError;
  }

  const newUser = {
    id: nextUserId++,
    name,
    email,
    username,
    password: passwordHash,
    status,
    role: 'user',
    isBlocked: false,
    permissions: [],
    createdAt: new Date().toISOString()
  };

  inMemoryUsers.unshift(newUser);
  return { ...newUser };
}

async function ensurePrivilegedUser(email, password, role) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const adminPassword = String(password || '');
  if (!normalizedEmail && !adminPassword) {
    return null;
  }
  if (!normalizedEmail || adminPassword.length < 8) {
    const roleLabel = role === 'superadmin' ? 'SUPERADMIN' : 'ADMIN';
    throw new Error(`Set both ${roleLabel}_EMAIL and a ${roleLabel}_PASSWORD of at least 8 characters.`);
  }

  if (dbStatus === 'connected') {
    const existing = await pool.query('SELECT * FROM users WHERE LOWER(email) = $1', [normalizedEmail]);
    if (existing.rows[0]) {
      const result = await pool.query(
        `UPDATE users
         SET role = $1, status = 'active', is_blocked = FALSE,
             permissions = CASE
               WHEN $1 = 'admin'
                 AND (LOWER(COALESCE(role, 'user')) <> 'admin' OR permissions IS NULL)
               THEN $3::jsonb
               ELSE permissions
             END
         WHERE id = $2 RETURNING *`,
        [role, existing.rows[0].id, JSON.stringify(DEFAULT_ADMIN_PERMISSIONS)]
      );
      return userRowToRecord(result.rows[0]);
    }

    const passwordHash = await hashPassword(adminPassword);
    const result = await pool.query(
      `INSERT INTO users (name, email, username, password, status, role, is_blocked, permissions)
       VALUES ($1, $2, $2, $3, 'active', $4, FALSE, $5::jsonb)
       RETURNING *`,
      [
        role === 'admin' ? 'Administrator' : 'Superadmin',
        normalizedEmail,
        passwordHash,
        role,
        JSON.stringify(role === 'admin' ? DEFAULT_ADMIN_PERMISSIONS : [])
      ]
    );
    return userRowToRecord(result.rows[0]);
  }

  const existing = inMemoryUsers.find((user) => user.email.toLowerCase() === normalizedEmail);
  if (existing) {
    const wasAdmin = existing.role === 'admin';
    existing.role = role;
    existing.status = 'active';
    existing.isBlocked = false;
    if (role === 'admin' && (!wasAdmin || !Array.isArray(existing.permissions))) {
      existing.permissions = [...DEFAULT_ADMIN_PERMISSIONS];
    }
    return { ...existing };
  }

  const passwordHash = await hashPassword(adminPassword);
  const admin = {
    id: nextUserId++,
    name: role === 'admin' ? 'Administrator' : 'Superadmin',
    email: normalizedEmail,
    username: normalizedEmail,
    password: passwordHash,
    status: 'active',
    role,
    isBlocked: false,
    permissions: role === 'admin' ? [...DEFAULT_ADMIN_PERMISSIONS] : [],
    createdAt: new Date().toISOString()
  };
  inMemoryUsers.unshift(admin);
  return { ...admin };
}

async function ensureAdminUser(email, password) {
  return ensurePrivilegedUser(email, password, 'admin');
}

async function ensureSuperAdminUser(email, password) {
  return ensurePrivilegedUser(email, password, 'superadmin');
}

async function updateManagedUser(userId, rawUser) {
  const name = String(rawUser.name || '').trim();
  const email = String(rawUser.email || '').trim();
  if (!name || name.length > 255 || !email || email.length > 255) {
    const error = new Error('Name and email are required and must be 255 characters or fewer.');
    error.code = 'VALIDATION_ERROR';
    throw error;
  }

  if (dbStatus === 'connected') {
    const duplicate = await pool.query(
      'SELECT 1 FROM users WHERE LOWER(email) = LOWER($1) AND id <> $2',
      [email, userId]
    );
    if (duplicate.rowCount) {
      const error = new Error('A user with this email already exists.');
      error.code = 'DUPLICATE_EMAIL';
      throw error;
    }

    const result = await pool.query(
      `UPDATE users SET name = $1, email = $2
       WHERE id = $3 AND LOWER(COALESCE(role, 'user')) <> 'superadmin'
       RETURNING *`,
      [name, email, userId]
    );
    return result.rows[0] ? userRowToRecord(result.rows[0]) : null;
  }

  const user = inMemoryUsers.find((item) =>
    String(item.id) === String(userId) && String(item.role || 'user').toLowerCase() !== 'superadmin'
  );
  if (!user) {
    return null;
  }
  const duplicate = inMemoryUsers.find((item) =>
    String(item.id) !== String(userId) && item.email.toLowerCase() === email.toLowerCase()
  );
  if (duplicate) {
    const error = new Error('A user with this email already exists.');
    error.code = 'DUPLICATE_EMAIL';
    throw error;
  }

  const previousEmail = user.email;
  user.name = name;
  user.email = email;
  if (!user.username || user.username === previousEmail) {
    user.username = email;
  }
  return { ...user };
}

async function setUserBlocked(userId, isBlocked) {
  if (dbStatus === 'connected') {
    const result = await pool.query(
      `UPDATE users SET is_blocked = $1
       WHERE id = $2 AND LOWER(COALESCE(role, 'user')) <> 'superadmin'
       RETURNING *`,
      [isBlocked, userId]
    );
    const user = result.rows[0] ? userRowToRecord(result.rows[0]) : null;
    if (user && isBlocked) {
      await pool.query('DELETE FROM user_sessions WHERE user_id = $1', [userId]);
    }
    return user;
  }

  const user = inMemoryUsers.find((item) =>
    String(item.id) === String(userId) && String(item.role || 'user').toLowerCase() !== 'superadmin'
  );
  if (!user) {
    return null;
  }
  user.isBlocked = isBlocked;
  if (isBlocked) {
    for (const [sessionHash, session] of inMemorySessions) {
      if (String(session.userId) === String(userId)) {
        inMemorySessions.delete(sessionHash);
      }
    }
  }
  return { ...user };
}

async function updateUserPassword(userId, password) {
  if (dbStatus === 'connected') {
    try {
      await pool.query('UPDATE users SET password = $1 WHERE id = $2', [password, userId]);
    } catch (error) {
      console.warn('Database password update failed. Updating in-memory user if available.', error.message);
    }
  }

  const user = inMemoryUsers.find((item) => String(item.id) === String(userId));
  if (user) {
    user.password = password;
  }
}

async function createPasswordResetToken(tokenHash, userId, expiresAt) {
  if (dbStatus === 'connected') {
    await pool.query('DELETE FROM password_reset_tokens WHERE user_id = $1 OR expires_at <= NOW()', [userId]);
    await pool.query(
      'INSERT INTO password_reset_tokens (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
      [tokenHash, userId, expiresAt]
    );
    return;
  }

  for (const [storedHash, reset] of inMemoryPasswordResets) {
    if (String(reset.userId) === String(userId) || reset.expiresAt <= Date.now()) {
      inMemoryPasswordResets.delete(storedHash);
    }
  }
  inMemoryPasswordResets.set(tokenHash, {
    userId,
    expiresAt: new Date(expiresAt).getTime()
  });
}

async function deletePasswordResetTokens(userId) {
  if (dbStatus === 'connected') {
    await pool.query('DELETE FROM password_reset_tokens WHERE user_id = $1', [userId]);
    return;
  }

  for (const [storedHash, reset] of inMemoryPasswordResets) {
    if (String(reset.userId) === String(userId)) {
      inMemoryPasswordResets.delete(storedHash);
    }
  }
}

async function resetPasswordWithToken(tokenHash, passwordHash) {
  if (dbStatus === 'connected') {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const tokenResult = await client.query(
        `SELECT user_id FROM password_reset_tokens
         WHERE token_hash = $1 AND expires_at > NOW()
         FOR UPDATE`,
        [tokenHash]
      );
      if (!tokenResult.rows[0]) {
        await client.query('ROLLBACK');
        return false;
      }

      const userId = tokenResult.rows[0].user_id;
      const updateResult = await client.query(
        'UPDATE users SET password = $1 WHERE id = $2',
        [passwordHash, userId]
      );
      if (!updateResult.rowCount) {
        await client.query('ROLLBACK');
        return false;
      }
      await client.query('DELETE FROM password_reset_tokens WHERE user_id = $1', [userId]);
      await client.query('DELETE FROM user_sessions WHERE user_id = $1', [userId]);
      await client.query('COMMIT');
      return true;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  const reset = inMemoryPasswordResets.get(tokenHash);
  if (!reset || reset.expiresAt <= Date.now()) {
    inMemoryPasswordResets.delete(tokenHash);
    return false;
  }

  const user = inMemoryUsers.find((item) => String(item.id) === String(reset.userId));
  if (!user) {
    inMemoryPasswordResets.delete(tokenHash);
    return false;
  }

  user.password = passwordHash;
  for (const [storedHash, storedReset] of inMemoryPasswordResets) {
    if (String(storedReset.userId) === String(reset.userId)) {
      inMemoryPasswordResets.delete(storedHash);
    }
  }
  for (const [sessionHash, session] of inMemorySessions) {
    if (String(session.userId) === String(reset.userId)) {
      inMemorySessions.delete(sessionHash);
    }
  }
  return true;
}

async function createSession(tokenHash, userId, expiresAt) {
  if (dbStatus === 'connected') {
    try {
      await pool.query('DELETE FROM user_sessions WHERE expires_at <= NOW()');
      await pool.query(
        'INSERT INTO user_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
        [tokenHash, userId, expiresAt]
      );
      return;
    } catch (error) {
      console.warn('Database session creation failed. Using in-memory session store.', error.message);
    }
  }

  inMemorySessions.set(tokenHash, { userId, expiresAt: new Date(expiresAt).getTime() });
}

async function getSession(tokenHash) {
  if (dbStatus === 'connected') {
    try {
      const result = await pool.query(
        `SELECT user_id FROM user_sessions
         WHERE token_hash = $1 AND expires_at > NOW()`,
        [tokenHash]
      );
      if (result.rows[0]) {
        return { userId: result.rows[0].user_id };
      }

      const fallbackSession = inMemorySessions.get(tokenHash);
      if (fallbackSession && fallbackSession.expiresAt > Date.now()) {
        return { userId: fallbackSession.userId };
      }
      inMemorySessions.delete(tokenHash);
      return null;
    } catch (error) {
      console.warn('Database session lookup failed. Checking in-memory session store.', error.message);
    }
  }

  const session = inMemorySessions.get(tokenHash);
  if (!session || session.expiresAt <= Date.now()) {
    inMemorySessions.delete(tokenHash);
    return null;
  }
  return { userId: session.userId };
}

async function deleteSession(tokenHash) {
  if (dbStatus === 'connected') {
    try {
      await pool.query('DELETE FROM user_sessions WHERE token_hash = $1', [tokenHash]);
    } catch (error) {
      console.error('Database session deletion failed:', error.message);
      inMemorySessions.delete(tokenHash);
      throw error;
    }
  }

  inMemorySessions.delete(tokenHash);
}

async function updateUserStatus(userId, newStatus) {
  const status = String(newStatus || 'pending').trim().toLowerCase();

  if (!status) {
    const error = new Error('Status is required.');
    error.code = 'VALIDATION_ERROR';
    throw error;
  }

  if (dbStatus === 'connected') {
    try {
      const result = await pool.query(
        'UPDATE users SET status = $1 WHERE id = $2 RETURNING *;',
        [status, userId]
      );
      return result.rows[0] ? userRowToRecord(result.rows[0]) : null;
    } catch (error) {
      console.warn('Database update failed. Falling back to in-memory store.', error.message);
    }
  }

  const userIndex = inMemoryUsers.findIndex((user) => String(user.id) === String(userId));
  if (userIndex === -1) {
    return null;
  }

  inMemoryUsers[userIndex] = {
    ...inMemoryUsers[userIndex],
    status
  };

  return { ...inMemoryUsers[userIndex] };
}

async function approvePendingUser(userId) {
  if (dbStatus === 'connected') {
    const result = await pool.query(
      `UPDATE users SET status = 'active'
       WHERE id = $1 AND status = 'pending'
         AND LOWER(COALESCE(role, 'user')) <> 'superadmin'
       RETURNING *`,
      [userId]
    );
    return result.rows[0] ? userRowToRecord(result.rows[0]) : null;
  }

  const user = inMemoryUsers.find((item) =>
    String(item.id) === String(userId)
    && item.status === 'pending'
    && String(item.role || 'user').toLowerCase() !== 'superadmin'
  );
  if (!user) {
    return null;
  }
  user.status = 'active';
  return { ...user };
}


async function setUserRole(userId, role, adminPermissions = DEFAULT_ADMIN_PERMISSIONS) {
  if (!['user', 'admin'].includes(role)) {
    const error = new Error('Role must be user or admin.');
    error.code = 'VALIDATION_ERROR';
    throw error;
  }
  const permissions = role === 'admin' ? normalizePermissions(adminPermissions) : [];

  if (dbStatus === 'connected') {
    const result = await pool.query(
      `UPDATE users SET role = $1, permissions = $3::jsonb
       WHERE id = $2 AND status = 'active'
         AND LOWER(COALESCE(role, 'user')) <> 'superadmin'
       RETURNING *`,
      [role, userId, JSON.stringify(permissions)]
    );
    return result.rows[0] ? userRowToRecord(result.rows[0]) : null;
  }

  const user = inMemoryUsers.find((item) =>
    String(item.id) === String(userId)
    && item.status === 'active'
    && String(item.role || 'user').toLowerCase() !== 'superadmin'
  );
  if (!user) {
    return null;
  }
  user.role = role;
  user.permissions = permissions;
  return { ...user };
}

async function setUserPermissions(userId, permissions) {
  const normalizedPermissions = normalizePermissions(permissions);
  if (
    !Array.isArray(permissions)
    || normalizedPermissions.length !== permissions.length
    || new Set(permissions).size !== permissions.length
  ) {
    const error = new Error('Permissions must contain only known, unique permission names.');
    error.code = 'VALIDATION_ERROR';
    throw error;
  }

  if (dbStatus === 'connected') {
    const result = await pool.query(
      `UPDATE users SET permissions = $1::jsonb
       WHERE id = $2 AND LOWER(COALESCE(role, 'user')) = 'admin'
       RETURNING *`,
      [JSON.stringify(normalizedPermissions), userId]
    );
    return result.rows[0] ? userRowToRecord(result.rows[0]) : null;
  }

  const user = inMemoryUsers.find((item) =>
    String(item.id) === String(userId) && String(item.role || 'user').toLowerCase() === 'admin'
  );
  if (!user) {
    return null;
  }
  user.permissions = normalizedPermissions;
  return { ...user };
}

module.exports = {
  pool,
  connectDatabase,
  initializeDatabase,
  getDbStatus,
  listUsers,
function customerRowToRecord(row) {
  return {
    custno: row.custno,
    custname: row.custname || '',
    address: row.address || '',
    payterm: row.payterm || '',
    status: row.status || 'Active',
    stamp: row.stamp || null
  };
}

async function listCustomers({ search = '', payterm = '', status = 'Active' } = {}) {
  const normalizedSearch = String(search || '').trim();
  const normalizedPayterm = String(payterm || '').trim().toUpperCase();
  const normalizedStatusRaw = String(status || 'Active').trim().toLowerCase();
  const normalizedStatus = normalizedStatusRaw === 'all'
    ? 'All'
    : normalizedStatusRaw === 'inactive'
      ? 'Inactive'
      : 'Active';

  if (dbStatus === 'connected') {
    const conditions = [];
    const params = [];
    if (normalizedStatus !== 'All') {
      params.push(normalizedStatus);
      conditions.push(`LOWER(COALESCE(status, 'Active')) = LOWER($${params.length})`);
    }
    if (normalizedPayterm && normalizedPayterm !== 'ALL') {
      params.push(normalizedPayterm);
      conditions.push(`UPPER(COALESCE(payterm, '')) = $${params.length}`);
    }
    if (normalizedSearch) {
      params.push(`%${normalizedSearch}%`);
      const p = `$${params.length}`;
      conditions.push(`(custno ILIKE ${p} OR custname ILIKE ${p} OR address ILIKE ${p})`);
    }
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await pool.query(
      `SELECT custno, custname, address, payterm, COALESCE(status, 'Active') AS status, stamp
       FROM customer
       ${whereClause}
       ORDER BY custno ASC`,
      params
    );
    return result.rows.map(customerRowToRecord);
  }

  const needle = normalizedSearch.toLowerCase();
  return inMemoryCustomers
    .filter((customer) => {
      const custStatus = String(customer.status || 'Active');
      if (normalizedStatus !== 'All' && custStatus.toLowerCase() !== normalizedStatus.toLowerCase()) {
        return false;
      }
      if (normalizedPayterm && normalizedPayterm !== 'ALL' && String(customer.payterm || '').toUpperCase() !== normalizedPayterm) {
        return false;
      }
      if (needle) {
        const haystack = `${customer.custno} ${customer.custname} ${customer.address}`.toLowerCase();
        if (!haystack.includes(needle)) {
          return false;
        }
      }
      return true;
    })
    .sort((a, b) => a.custno.localeCompare(b.custno))
    .map((customer) => ({ ...customer }));
}

function normalizeCustNo(value) {
  return String(value || '').trim().toUpperCase();
}

function nextCustomerCode(existingCodes) {
  let maxNumber = 0;
  for (const code of existingCodes) {
    const match = /^C(\d+)$/i.exec(String(code || '').trim());
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (parsed > maxNumber) {
        maxNumber = parsed;
      }
    }
  }
  return `C${String(maxNumber + 1).padStart(4, '0')}`;
}

async function getCustomerByNo(custno) {
  const normalizedCode = normalizeCustNo(custno);
  if (!normalizedCode) {
    return null;
  }

  if (dbStatus === 'connected') {
    const result = await pool.query(
      `SELECT custno, custname, address, payterm, COALESCE(status, 'Active') AS status, stamp
       FROM customer
       WHERE UPPER(custno) = $1
       LIMIT 1`,
      [normalizedCode]
    );
    return result.rows[0] ? customerRowToRecord(result.rows[0]) : null;
  }

  const found = inMemoryCustomers.find((item) => normalizeCustNo(item.custno) === normalizedCode);
  return found ? { ...found } : null;
}

async function createCustomer({ custno = '', custname, address, payterm }) {
  const normalizedName = String(custname || '').trim();
  const normalizedAddress = String(address || '').trim();
  const normalizedPayterm = String(payterm || '').trim().toUpperCase();
  let normalizedCode = normalizeCustNo(custno);

  setUserRole,
  setUserPermissions
  if (dbStatus === 'connected') {
    if (!normalizedCode) {
      const existing = await pool.query('SELECT custno FROM customer');
      normalizedCode = nextCustomerCode(existing.rows.map((row) => row.custno));
    }
    try {
      const result = await pool.query(
        `INSERT INTO customer (custno, custname, address, payterm, status, stamp)
         VALUES ($1, $2, $3, $4, 'Active', NOW())
         RETURNING custno, custname, address, payterm, COALESCE(status, 'Active') AS status, stamp`,
        [normalizedCode, normalizedName, normalizedAddress, normalizedPayterm]
      );
      return customerRowToRecord(result.rows[0]);
    } catch (error) {
      if (error.code === '23505') {
        const duplicateError = new Error(`Customer number ${normalizedCode} already exists.`);
        duplicateError.code = 'DUPLICATE_CUSTOMER';
        throw duplicateError;
      }
      throw error;
    }
  }

  if (!normalizedCode) {
    normalizedCode = nextCustomerCode(inMemoryCustomers.map((item) => item.custno));
  }
  const duplicate = inMemoryCustomers.find((item) => normalizeCustNo(item.custno) === normalizedCode);
  if (duplicate) {
    const duplicateError = new Error(`Customer number ${normalizedCode} already exists.`);
    duplicateError.code = 'DUPLICATE_CUSTOMER';
    throw duplicateError;
  }

  const record = {
    custno: normalizedCode,
    custname: normalizedName,
    address: normalizedAddress,
    payterm: normalizedPayterm,
    status: 'Active',
    stamp: new Date().toISOString()
  };
  inMemoryCustomers.push(record);
  return { ...record };
}

async function updateCustomer(custno, { custname, address, payterm }) {
  const normalizedCode = normalizeCustNo(custno);
  const normalizedName = String(custname || '').trim();
  const normalizedAddress = String(address || '').trim();
  const normalizedPayterm = String(payterm || '').trim().toUpperCase();

  if (dbStatus === 'connected') {
    const result = await pool.query(
      `UPDATE customer
       SET custname = $1, address = $2, payterm = $3, stamp = NOW()
       WHERE UPPER(custno) = $4
       RETURNING custno, custname, address, payterm, COALESCE(status, 'Active') AS status, stamp`,
      [normalizedName, normalizedAddress, normalizedPayterm, normalizedCode]
    );
    return result.rows[0] ? customerRowToRecord(result.rows[0]) : null;
  }

  const customer = inMemoryCustomers.find((item) => normalizeCustNo(item.custno) === normalizedCode);
  if (!customer) {
    return null;
  }
  customer.custname = normalizedName;
  customer.address = normalizedAddress;
  customer.payterm = normalizedPayterm;
  customer.stamp = new Date().toISOString();
  return { ...customer };
}

async function setCustomerStatus(custno, status) {
  const normalizedCode = normalizeCustNo(custno);
  const nextStatus = String(status || '').trim().toLowerCase() === 'inactive' ? 'Inactive' : 'Active';

  if (dbStatus === 'connected') {
    const result = await pool.query(
      `UPDATE customer
       SET status = $1, stamp = NOW()
       WHERE UPPER(custno) = $2
       RETURNING custno, custname, address, payterm, COALESCE(status, 'Active') AS status, stamp`,
      [nextStatus, normalizedCode]
    );
    return result.rows[0] ? customerRowToRecord(result.rows[0]) : null;
  }

  const customer = inMemoryCustomers.find((item) => normalizeCustNo(item.custno) === normalizedCode);
  if (!customer) {
    return null;
  }
  customer.status = nextStatus;
  customer.stamp = new Date().toISOString();
  return { ...customer };
}

function productRowToRecord(row) {
  return {
    prodcode: row.prodcode,
    description: row.description || '',
    unit: row.unit || '',
    status: row.status || 'Active',
    stamp: row.stamp || null,
    currentPrice: row.current_price !== undefined && row.current_price !== null
      ? Number(row.current_price)
      : null,
    priceEffDate: row.price_effdate ? formatDateOnly(row.price_effdate) : null
  };
}

function resolveCurrentPriceInMemory(prodcode, asOfDate) {
  const normalizedCode = normalizeProdCode(prodcode);
  const cutoff = formatDateOnly(asOfDate || new Date().toISOString().slice(0, 10));
  const matches = inMemoryPriceHistory
    .filter((entry) =>
      normalizeProdCode(entry.prodcode) === normalizedCode
      && formatDateOnly(entry.effdate) <= cutoff
    )
    .sort((a, b) => formatDateOnly(b.effdate).localeCompare(formatDateOnly(a.effdate)));
  if (!matches.length) {
    return { currentPrice: null, priceEffDate: null };
  }
  return {
    currentPrice: Number(matches[0].unitprice),
    priceEffDate: formatDateOnly(matches[0].effdate)
  };
}

async function getCurrentPrice(prodcode, asOfDate = new Date().toISOString().slice(0, 10)) {
  const normalizedCode = normalizeProdCode(prodcode);
  const cutoff = formatDateOnly(asOfDate);
  if (!normalizedCode) {
    return { currentPrice: null, priceEffDate: null };
  }

  if (dbStatus === 'connected') {
    const result = await pool.query(
      `SELECT unitprice AS current_price, TO_CHAR(effdate, 'YYYY-MM-DD') AS price_effdate
       FROM pricehist
       WHERE UPPER(prodcode) = $1 AND effdate <= $2::date
       ORDER BY effdate DESC
       LIMIT 1`,
      [normalizedCode, cutoff]
    );
    if (!result.rows[0]) {
      return { currentPrice: null, priceEffDate: null };
    }
    return {
      currentPrice: Number(result.rows[0].current_price),
      priceEffDate: result.rows[0].price_effdate
    };
  }

  return resolveCurrentPriceInMemory(normalizedCode, cutoff);
}

async function listProducts({ search = '', unit = '', status = 'Active', asOf = '' } = {}) {
  const normalizedSearch = String(search || '').trim();
  const normalizedUnit = String(unit || '').trim().toLowerCase();
  const normalizedStatusRaw = String(status || 'Active').trim().toLowerCase();
  const normalizedStatus = normalizedStatusRaw === 'all'
    ? 'All'
    : normalizedStatusRaw === 'inactive'
      ? 'Inactive'
      : 'Active';
  const cutoffDate = formatDateOnly(asOf || new Date().toISOString().slice(0, 10));

  if (dbStatus === 'connected') {
    const conditions = [];
    const params = [cutoffDate];
    if (normalizedStatus !== 'All') {
      params.push(normalizedStatus);
      conditions.push(`LOWER(COALESCE(p.status, 'Active')) = LOWER($${params.length})`);
    }
    if (normalizedUnit && normalizedUnit !== 'all') {
      params.push(normalizedUnit);
      conditions.push(`LOWER(COALESCE(p.unit, '')) = $${params.length}`);
    }
    if (normalizedSearch) {
      params.push(`%${normalizedSearch}%`);
      const p = `$${params.length}`;
      conditions.push(`(p.prodcode ILIKE ${p} OR p.description ILIKE ${p})`);
    }
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await pool.query(
      `SELECT p.prodcode, p.description, p.unit, COALESCE(p.status, 'Active') AS status, p.stamp,
              cp.unitprice AS current_price, TO_CHAR(cp.effdate, 'YYYY-MM-DD') AS price_effdate
       FROM product p
       LEFT JOIN LATERAL (
         SELECT ph.unitprice, ph.effdate
         FROM pricehist ph
         WHERE UPPER(ph.prodcode) = UPPER(p.prodcode) AND ph.effdate <= $1::date
         ORDER BY ph.effdate DESC
         LIMIT 1
       ) cp ON TRUE
       ${whereClause}
       ORDER BY p.prodcode ASC`,
      params
    );
    return result.rows.map(productRowToRecord);
  }

  const needle = normalizedSearch.toLowerCase();
  return inMemoryProducts
    .filter((product) => {
      const prodStatus = String(product.status || 'Active');
      if (normalizedStatus !== 'All' && prodStatus.toLowerCase() !== normalizedStatus.toLowerCase()) {
        return false;
      }
      if (normalizedUnit && normalizedUnit !== 'all' && String(product.unit || '').toLowerCase() !== normalizedUnit) {
        return false;
      }
      if (needle) {
        const haystack = `${product.prodcode} ${product.description}`.toLowerCase();
        if (!haystack.includes(needle)) {
          return false;
        }
      }
      return true;
    })
    .sort((a, b) => a.prodcode.localeCompare(b.prodcode))
    .map((product) => ({
      ...product,
      ...resolveCurrentPriceInMemory(product.prodcode, cutoffDate)
    }));
}

function normalizeProdCode(value) {
  return String(value || '').trim().toUpperCase();
}

function nextProductCode(existingCodes) {
  let maxNumber = 0;
  for (const code of existingCodes) {
    const match = /^PD(\d+)$/i.exec(String(code || '').trim());
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (parsed > maxNumber) {
        maxNumber = parsed;
      }
    }
  }
  return `PD${String(maxNumber + 1).padStart(4, '0')}`;
}

async function getProductByCode(prodcode, asOf = '') {
  const normalizedCode = normalizeProdCode(prodcode);
  if (!normalizedCode) {
    return null;
  }
  const cutoffDate = formatDateOnly(asOf || new Date().toISOString().slice(0, 10));

  if (dbStatus === 'connected') {
    const result = await pool.query(
      `SELECT p.prodcode, p.description, p.unit, COALESCE(p.status, 'Active') AS status, p.stamp,
              cp.unitprice AS current_price, TO_CHAR(cp.effdate, 'YYYY-MM-DD') AS price_effdate
       FROM product p
       LEFT JOIN LATERAL (
         SELECT ph.unitprice, ph.effdate
         FROM pricehist ph
         WHERE UPPER(ph.prodcode) = UPPER(p.prodcode) AND ph.effdate <= $2::date
         ORDER BY ph.effdate DESC
         LIMIT 1
       ) cp ON TRUE
       WHERE UPPER(p.prodcode) = $1
       LIMIT 1`,
      [normalizedCode, cutoffDate]
    );
    return result.rows[0] ? productRowToRecord(result.rows[0]) : null;
  }

  const found = inMemoryProducts.find((item) => normalizeProdCode(item.prodcode) === normalizedCode);
  return found ? { ...found, ...resolveCurrentPriceInMemory(found.prodcode, cutoffDate) } : null;
}

async function createProduct({ prodcode = '', description, unit }) {
  const normalizedDescription = String(description || '').trim();
  const normalizedUnit = String(unit || '').trim().toLowerCase();
  let normalizedCode = normalizeProdCode(prodcode);

  if (dbStatus === 'connected') {
    if (!normalizedCode) {
      const existing = await pool.query('SELECT prodcode FROM product');
      normalizedCode = nextProductCode(existing.rows.map((row) => row.prodcode));
    }
    try {
      const result = await pool.query(
        `INSERT INTO product (prodcode, description, unit, status, stamp)
         VALUES ($1, $2, $3, 'Active', NOW())
         RETURNING prodcode, description, unit, COALESCE(status, 'Active') AS status, stamp`,
        [normalizedCode, normalizedDescription, normalizedUnit]
      );
      return productRowToRecord(result.rows[0]);
    } catch (error) {
      if (error.code === '23505') {
        const duplicateError = new Error(`Product code ${normalizedCode} already exists.`);
        duplicateError.code = 'DUPLICATE_PRODUCT';
        throw duplicateError;
      }
      throw error;
    }
  }

  if (!normalizedCode) {
    normalizedCode = nextProductCode(inMemoryProducts.map((item) => item.prodcode));
  }
  const duplicate = inMemoryProducts.find((item) => normalizeProdCode(item.prodcode) === normalizedCode);
  if (duplicate) {
    const duplicateError = new Error(`Product code ${normalizedCode} already exists.`);
    duplicateError.code = 'DUPLICATE_PRODUCT';
    throw duplicateError;
  }

  const record = {
    prodcode: normalizedCode,
    description: normalizedDescription,
    unit: normalizedUnit,
    status: 'Active',
    stamp: new Date().toISOString()
  };
  inMemoryProducts.push(record);
  return { ...record };
}

async function updateProduct(prodcode, { description, unit }) {
  const normalizedCode = normalizeProdCode(prodcode);
  const normalizedDescription = String(description || '').trim();
  const normalizedUnit = String(unit || '').trim().toLowerCase();

  if (dbStatus === 'connected') {
    const result = await pool.query(
      `UPDATE product
       SET description = $1, unit = $2, stamp = NOW()
       WHERE UPPER(prodcode) = $3
       RETURNING prodcode, description, unit, COALESCE(status, 'Active') AS status, stamp`,
      [normalizedDescription, normalizedUnit, normalizedCode]
    );
    return result.rows[0] ? productRowToRecord(result.rows[0]) : null;
  }

  const product = inMemoryProducts.find((item) => normalizeProdCode(item.prodcode) === normalizedCode);
  if (!product) {
    return null;
  }
  product.description = normalizedDescription;
  product.unit = normalizedUnit;
  product.stamp = new Date().toISOString();
  return { ...product };
}

async function setProductStatus(prodcode, status) {
  const normalizedCode = normalizeProdCode(prodcode);
  const nextStatus = String(status || '').trim().toLowerCase() === 'inactive' ? 'Inactive' : 'Active';

  if (dbStatus === 'connected') {
    const result = await pool.query(
      `UPDATE product
       SET status = $1, stamp = NOW()
       WHERE UPPER(prodcode) = $2
       RETURNING prodcode, description, unit, COALESCE(status, 'Active') AS status, stamp`,
      [nextStatus, normalizedCode]
    );
    return result.rows[0] ? productRowToRecord(result.rows[0]) : null;
  }

  const product = inMemoryProducts.find((item) => normalizeProdCode(item.prodcode) === normalizedCode);
  if (!product) {
    return null;
  }
  product.status = nextStatus;
  product.stamp = new Date().toISOString();
  return { ...product };
}

function formatDateOnly(value) {
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  return String(value || '').trim().slice(0, 10);
}

function priceHistoryRowToRecord(row) {
  return {
    prodcode: row.prodcode,
    effdate: formatDateOnly(row.effdate),
    unitprice: Number(row.unitprice)
  };
}

async function listPriceHistory(prodcode) {
  const normalizedCode = normalizeProdCode(prodcode);
  if (!normalizedCode) {
    return [];
  }

  if (dbStatus === 'connected') {
    const result = await pool.query(
      `SELECT prodcode, TO_CHAR(effdate, 'YYYY-MM-DD') AS effdate, unitprice
       FROM pricehist
       WHERE UPPER(prodcode) = $1
       ORDER BY effdate DESC`,
      [normalizedCode]
    );
    return result.rows.map(priceHistoryRowToRecord);
  }

  return inMemoryPriceHistory
    .filter((entry) => normalizeProdCode(entry.prodcode) === normalizedCode)
    .sort((a, b) => b.effdate.localeCompare(a.effdate))
    .map((entry) => ({
      prodcode: entry.prodcode,
      effdate: formatDateOnly(entry.effdate),
      unitprice: Number(entry.unitprice)
    }));
}

async function addPriceHistory(prodcode, { effdate, unitprice }) {
  const normalizedCode = normalizeProdCode(prodcode);
  const normalizedDate = formatDateOnly(effdate);
  const numericPrice = Number(Number(unitprice).toFixed(2));

  if (dbStatus === 'connected') {
    try {
      const result = await pool.query(
        `INSERT INTO pricehist (effdate, prodcode, unitprice)
         VALUES ($1::date, $2, $3)
         RETURNING prodcode, TO_CHAR(effdate, 'YYYY-MM-DD') AS effdate, unitprice`,
        [normalizedDate, normalizedCode, numericPrice]
      );
      return priceHistoryRowToRecord(result.rows[0]);
    } catch (error) {
      if (error.code === '23505') {
        const duplicateError = new Error(`A price entry for ${normalizedCode} on ${normalizedDate} already exists.`);
        duplicateError.code = 'DUPLICATE_PRICE_ENTRY';
        throw duplicateError;
      }
      throw error;
    }
  }

  const duplicate = inMemoryPriceHistory.find((entry) =>
    normalizeProdCode(entry.prodcode) === normalizedCode
    && formatDateOnly(entry.effdate) === normalizedDate
  );
  if (duplicate) {
    const duplicateError = new Error(`A price entry for ${normalizedCode} on ${normalizedDate} already exists.`);
    duplicateError.code = 'DUPLICATE_PRICE_ENTRY';
    throw duplicateError;
  }

  const record = {
    prodcode: normalizedCode,
    effdate: normalizedDate,
    unitprice: numericPrice
  };
  inMemoryPriceHistory.push(record);
  return { ...record };
}

async function updatePriceHistory(prodcode, originalEffdate, { effdate, unitprice }) {
  const normalizedCode = normalizeProdCode(prodcode);
  const oldDate = formatDateOnly(originalEffdate);
  const newDate = formatDateOnly(effdate);
  const numericPrice = Number(Number(unitprice).toFixed(2));

  if (dbStatus === 'connected') {
    try {
      const result = await pool.query(
        `UPDATE pricehist
         SET effdate = $1::date, unitprice = $2
         WHERE UPPER(prodcode) = $3 AND effdate = $4::date
         RETURNING prodcode, TO_CHAR(effdate, 'YYYY-MM-DD') AS effdate, unitprice`,
        [newDate, numericPrice, normalizedCode, oldDate]
      );
      return result.rows[0] ? priceHistoryRowToRecord(result.rows[0]) : null;
    } catch (error) {
      if (error.code === '23505') {
        const duplicateError = new Error(`A price entry for ${normalizedCode} on ${newDate} already exists.`);
        duplicateError.code = 'DUPLICATE_PRICE_ENTRY';
        throw duplicateError;
      }
      throw error;
    }
  }

  const target = inMemoryPriceHistory.find((entry) =>
    normalizeProdCode(entry.prodcode) === normalizedCode
    && formatDateOnly(entry.effdate) === oldDate
  );
  if (!target) {
    return null;
  }
  if (newDate !== oldDate) {
    const collision = inMemoryPriceHistory.find((entry) =>
      normalizeProdCode(entry.prodcode) === normalizedCode
      && formatDateOnly(entry.effdate) === newDate
    );
    if (collision) {
      const duplicateError = new Error(`A price entry for ${normalizedCode} on ${newDate} already exists.`);
      duplicateError.code = 'DUPLICATE_PRICE_ENTRY';
      throw duplicateError;
    }
  }
  target.effdate = newDate;
  target.unitprice = numericPrice;
  return { ...target };
}

async function deletePriceHistory(prodcode, effdate) {
  const normalizedCode = normalizeProdCode(prodcode);
  const targetDate = formatDateOnly(effdate);

  if (dbStatus === 'connected') {
    const result = await pool.query(
      `DELETE FROM pricehist
       WHERE UPPER(prodcode) = $1 AND effdate = $2::date
       RETURNING prodcode, TO_CHAR(effdate, 'YYYY-MM-DD') AS effdate, unitprice`,
      [normalizedCode, targetDate]
    );
    return result.rows[0] ? priceHistoryRowToRecord(result.rows[0]) : null;
  }

  const index = inMemoryPriceHistory.findIndex((entry) =>
    normalizeProdCode(entry.prodcode) === normalizedCode
    && formatDateOnly(entry.effdate) === targetDate
  );
  if (index === -1) {
    return null;
  }
  const [removed] = inMemoryPriceHistory.splice(index, 1);
  return { ...removed };
}

function departmentRowToRecord(row) {
  return {
    deptcode: row.deptcode,
    deptname: row.deptname || '',
    status: row.status || 'Active',
    stamp: row.stamp || null
  };
}

function normalizeDeptCode(value) {
  return String(value || '').trim().toUpperCase();
}

function nextDepartmentCode(existingCodes) {
  let maxNumber = 0;
  for (const code of existingCodes) {
    const match = /^D(\d+)$/i.exec(String(code || '').trim());
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (parsed > maxNumber) {
        maxNumber = parsed;
      }
    }
  }
  return `D${String(maxNumber + 1).padStart(2, '0')}`;
}

async function listDepartments({ search = '', status = 'Active' } = {}) {
  const normalizedSearch = String(search || '').trim();
  const normalizedStatusRaw = String(status || 'Active').trim().toLowerCase();
  const normalizedStatus = normalizedStatusRaw === 'all'
    ? 'All'
    : normalizedStatusRaw === 'inactive'
      ? 'Inactive'
      : 'Active';

  if (dbStatus === 'connected') {
    const conditions = [];
    const params = [];
    if (normalizedStatus !== 'All') {
      params.push(normalizedStatus);
      conditions.push(`LOWER(COALESCE(status, 'Active')) = LOWER($${params.length})`);
    }
    if (normalizedSearch) {
      params.push(`%${normalizedSearch}%`);
      const p = `$${params.length}`;
      conditions.push(`(deptcode ILIKE ${p} OR deptname ILIKE ${p})`);
    }
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await pool.query(
      `SELECT deptcode, deptname, COALESCE(status, 'Active') AS status, stamp
       FROM department
       ${whereClause}
       ORDER BY deptcode ASC`,
      params
    );
    return result.rows.map(departmentRowToRecord);
  }

  const needle = normalizedSearch.toLowerCase();
  return inMemoryDepartments
    .filter((department) => {
      const deptStatus = String(department.status || 'Active');
      if (normalizedStatus !== 'All' && deptStatus.toLowerCase() !== normalizedStatus.toLowerCase()) {
        return false;
      }
      if (needle) {
        const haystack = `${department.deptcode} ${department.deptname}`.toLowerCase();
        if (!haystack.includes(needle)) {
          return false;
        }
      }
      return true;
    })
    .sort((a, b) => a.deptcode.localeCompare(b.deptcode))
    .map((department) => ({ ...department }));
}

async function getDepartmentByCode(deptcode) {
  const normalizedCode = normalizeDeptCode(deptcode);
  if (!normalizedCode) {
    return null;
  }

  if (dbStatus === 'connected') {
    const result = await pool.query(
      `SELECT deptcode, deptname, COALESCE(status, 'Active') AS status, stamp
       FROM department
       WHERE UPPER(deptcode) = $1
       LIMIT 1`,
      [normalizedCode]
    );
    return result.rows[0] ? departmentRowToRecord(result.rows[0]) : null;
  }

  const found = inMemoryDepartments.find((item) => normalizeDeptCode(item.deptcode) === normalizedCode);
  return found ? { ...found } : null;
}

async function createDepartment({ deptcode = '', deptname }) {
  const normalizedName = String(deptname || '').trim();
  const explicitCode = normalizeDeptCode(deptcode);

  if (dbStatus === 'connected') {
    let targetCode = explicitCode;
    if (!targetCode) {
      const existing = await pool.query('SELECT deptcode FROM department');
      targetCode = nextDepartmentCode(existing.rows.map((row) => row.deptcode));
    } else {
      const duplicate = await pool.query('SELECT 1 FROM department WHERE UPPER(deptcode) = $1 LIMIT 1', [targetCode]);
      if (duplicate.rows.length > 0) {
        const error = new Error(`Department code ${targetCode} already exists.`);
        error.code = 'DUPLICATE_DEPARTMENT';
        throw error;
      }
    }

    const result = await pool.query(
      `INSERT INTO department (deptcode, deptname, status, stamp)
       VALUES ($1, $2, 'Active', NOW())
       RETURNING deptcode, deptname, COALESCE(status, 'Active') AS status, stamp`,
      [targetCode, normalizedName]
    );
    return departmentRowToRecord(result.rows[0]);
  }

  const targetCode = explicitCode || nextDepartmentCode(inMemoryDepartments.map((item) => item.deptcode));
  const duplicate = inMemoryDepartments.some((item) => normalizeDeptCode(item.deptcode) === targetCode);
  if (duplicate) {
    const error = new Error(`Department code ${targetCode} already exists.`);
    error.code = 'DUPLICATE_DEPARTMENT';
    throw error;
  }

  const record = {
    deptcode: targetCode,
    deptname: normalizedName,
    status: 'Active',
    stamp: new Date().toISOString()
  };
  inMemoryDepartments.push(record);
  return { ...record };
}

async function updateDepartment(deptcode, { deptname }) {
  const normalizedCode = normalizeDeptCode(deptcode);
  const normalizedName = String(deptname || '').trim();

  if (dbStatus === 'connected') {
    const result = await pool.query(
      `UPDATE department
       SET deptname = $2, stamp = NOW()
       WHERE UPPER(deptcode) = $1
       RETURNING deptcode, deptname, COALESCE(status, 'Active') AS status, stamp`,
      [normalizedCode, normalizedName]
    );
    return result.rows[0] ? departmentRowToRecord(result.rows[0]) : null;
  }

  const target = inMemoryDepartments.find((item) => normalizeDeptCode(item.deptcode) === normalizedCode);
  if (!target) {
    return null;
  }
  target.deptname = normalizedName;
  target.stamp = new Date().toISOString();
  return { ...target };
}

async function setDepartmentStatus(deptcode, status) {
  const normalizedCode = normalizeDeptCode(deptcode);
  const normalizedStatus = String(status || '').trim().toLowerCase() === 'inactive' ? 'Inactive' : 'Active';

  if (dbStatus === 'connected') {
    const result = await pool.query(
      `UPDATE department
       SET status = $2, stamp = NOW()
       WHERE UPPER(deptcode) = $1
       RETURNING deptcode, deptname, COALESCE(status, 'Active') AS status, stamp`,
      [normalizedCode, normalizedStatus]
    );
    return result.rows[0] ? departmentRowToRecord(result.rows[0]) : null;
  }

  const target = inMemoryDepartments.find((item) => normalizeDeptCode(item.deptcode) === normalizedCode);
  if (!target) {
    return null;
  }
  target.status = normalizedStatus;
  target.stamp = new Date().toISOString();
  return { ...target };
}


function jobRowToRecord(row) {
  return {
    jobcode: row.jobcode,
    jobdesc: row.jobdesc || '',
    status: row.status || 'Active',
    stamp: row.stamp || null
  };
}

function normalizeJobCode(value) {
  return String(value || '').trim().toUpperCase();
}

function nextJobCode(existingCodes) {
  let maxNumber = 0;
  for (const code of existingCodes) {
    const match = /^J(\d+)$/i.exec(String(code || '').trim());
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (parsed > maxNumber) {
        maxNumber = parsed;
      }
    }
  }
  return `J${String(maxNumber + 1).padStart(2, '0')}`;
}

async function listJobs({ search = '', status = 'Active' } = {}) {
  const normalizedSearch = String(search || '').trim();
  const normalizedStatusRaw = String(status || 'Active').trim().toLowerCase();
  const normalizedStatus = normalizedStatusRaw === 'all'
    ? 'All'
    : normalizedStatusRaw === 'inactive'
      ? 'Inactive'
      : 'Active';

  if (dbStatus === 'connected') {
    const conditions = [];
    const params = [];
    if (normalizedStatus !== 'All') {
      params.push(normalizedStatus);
      conditions.push(`LOWER(COALESCE(status, 'Active')) = LOWER(${params.length})`);
    }
    if (normalizedSearch) {
      params.push(`%${normalizedSearch}%`);
      const p = `${params.length}`;
      conditions.push(`(jobcode ILIKE ${p} OR jobdesc ILIKE ${p})`);
    }
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await pool.query(
      `SELECT jobcode, jobdesc, COALESCE(status, 'Active') AS status, stamp
       FROM job
       ${whereClause}
       ORDER BY jobcode ASC`,
      params
    );
    return result.rows.map(jobRowToRecord);
  }

  const needle = normalizedSearch.toLowerCase();
  return inMemoryJobs
    .filter((job) => {
      const jobStatus = String(job.status || 'Active');
      if (normalizedStatus !== 'All' && jobStatus.toLowerCase() !== normalizedStatus.toLowerCase()) {
        return false;
      }
      if (needle) {
        const haystack = `${job.jobcode} ${job.jobdesc}`.toLowerCase();
        if (!haystack.includes(needle)) {
          return false;
        }
      }
      return true;
    })
    .sort((a, b) => a.jobcode.localeCompare(b.jobcode))
    .map((job) => ({ ...job }));
}

async function getJobByCode(jobcode) {
  const normalizedCode = normalizeJobCode(jobcode);
  if (!normalizedCode) {
    return null;
  }

  if (dbStatus === 'connected') {
    const result = await pool.query(
      `SELECT jobcode, jobdesc, COALESCE(status, 'Active') AS status, stamp
       FROM job
       WHERE UPPER(jobcode) = $1
       LIMIT 1`,
      [normalizedCode]
    );
    return result.rows[0] ? jobRowToRecord(result.rows[0]) : null;
  }

  const found = inMemoryJobs.find((item) => normalizeJobCode(item.jobcode) === normalizedCode);
  return found ? { ...found } : null;
}

async function createJob({ jobcode = '', jobdesc }) {
  const normalizedDesc = String(jobdesc || '').trim();
  const explicitCode = normalizeJobCode(jobcode);

  if (dbStatus === 'connected') {
    let targetCode = explicitCode;
    if (!targetCode) {
      const existing = await pool.query('SELECT jobcode FROM job');
      targetCode = nextJobCode(existing.rows.map((row) => row.jobcode));
    } else {
      const duplicate = await pool.query('SELECT 1 FROM job WHERE UPPER(jobcode) = $1 LIMIT 1', [targetCode]);
      if (duplicate.rows.length > 0) {
        const error = new Error(`Job code ${targetCode} already exists.`);
        error.code = 'DUPLICATE_JOB';
        throw error;
      }
    }

    const result = await pool.query(
      `INSERT INTO job (jobcode, jobdesc, status, stamp)
       VALUES ($1, $2, 'Active', NOW())
       RETURNING jobcode, jobdesc, COALESCE(status, 'Active') AS status, stamp`,
      [targetCode, normalizedDesc]
    );
    return jobRowToRecord(result.rows[0]);
  }

  const targetCode = explicitCode || nextJobCode(inMemoryJobs.map((item) => item.jobcode));
  const duplicate = inMemoryJobs.some((item) => normalizeJobCode(item.jobcode) === targetCode);
  if (duplicate) {
    const error = new Error(`Job code ${targetCode} already exists.`);
    error.code = 'DUPLICATE_JOB';
    throw error;
  }

  const record = {
    jobcode: targetCode,
    jobdesc: normalizedDesc,
    status: 'Active',
    stamp: new Date().toISOString()
  };
  inMemoryJobs.push(record);
  return { ...record };
}

async function updateJob(jobcode, { jobdesc }) {
  const normalizedCode = normalizeJobCode(jobcode);
  const normalizedDesc = String(jobdesc || '').trim();

  if (dbStatus === 'connected') {
    const result = await pool.query(
      `UPDATE job
       SET jobdesc = $2, stamp = NOW()
       WHERE UPPER(jobcode) = $1
       RETURNING jobcode, jobdesc, COALESCE(status, 'Active') AS status, stamp`,
      [normalizedCode, normalizedDesc]
    );
    return result.rows[0] ? jobRowToRecord(result.rows[0]) : null;
  }

  const target = inMemoryJobs.find((item) => normalizeJobCode(item.jobcode) === normalizedCode);
  if (!target) {
    return null;
  }
  target.jobdesc = normalizedDesc;
  target.stamp = new Date().toISOString();
  return { ...target };
}

async function setJobStatus(jobcode, status) {
  const normalizedCode = normalizeJobCode(jobcode);
  const normalizedStatus = String(status || '').trim().toLowerCase() === 'inactive' ? 'Inactive' : 'Active';

  if (dbStatus === 'connected') {
    const result = await pool.query(
      `UPDATE job
       SET status = $2, stamp = NOW()
       WHERE UPPER(jobcode) = $1
       RETURNING jobcode, jobdesc, COALESCE(status, 'Active') AS status, stamp`,
      [normalizedCode, normalizedStatus]
    );
    return result.rows[0] ? jobRowToRecord(result.rows[0]) : null;
  }

  const target = inMemoryJobs.find((item) => normalizeJobCode(item.jobcode) === normalizedCode);
  if (!target) {
    return null;
  }
  target.status = normalizedStatus;
  target.stamp = new Date().toISOString();
  return { ...target };
}


function normalizeEmpNo(value) {
  return String(value || '').trim().toUpperCase();
}

function formatOptionalDate(value) {
  if (!value) {
    return null;
  }
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  const str = String(value).trim();
  return str ? str.slice(0, 10) : null;
}

function employeeRowToRecord(row) {
  const sepdate = formatOptionalDate(row.sepdate);
  const derivedStatus = row.status || (sepdate ? 'Inactive' : 'Active');
  return {
    empno: row.empno,
    lastname: row.lastname || '',
    firstname: row.firstname || '',
    gender: row.gender ? String(row.gender).trim().toUpperCase() : '',
    birthdate: formatOptionalDate(row.birthdate),
    hiredate: formatOptionalDate(row.hiredate),
    sepdate,
    status: derivedStatus,
    stamp: row.stamp || null
  };
}

async function listEmployees({ search = '', gender = '', status = 'Active' } = {}) {
  const normalizedSearch = String(search || '').trim();
  const normalizedGender = String(gender || '').trim().toUpperCase();
  const normalizedStatusRaw = String(status || 'Active').trim().toLowerCase();
  const normalizedStatus = normalizedStatusRaw === 'all'
    ? 'All'
    : normalizedStatusRaw === 'inactive'
      ? 'Inactive'
      : 'Active';

  if (dbStatus === 'connected') {
    const conditions = [];
    const params = [];
    if (normalizedStatus !== 'All') {
      params.push(normalizedStatus);
      conditions.push(`LOWER(COALESCE(NULLIF(status, ''), CASE WHEN sepdate IS NOT NULL THEN 'Inactive' ELSE 'Active' END)) = LOWER(${params.length})`);
    }
    if (normalizedGender && VALID_GENDERS.includes(normalizedGender)) {
      params.push(normalizedGender);
      conditions.push(`UPPER(TRIM(COALESCE(gender, ''))) = ${params.length}`);
    }
    if (normalizedSearch) {
      params.push(`%${normalizedSearch}%`);
      const p = `${params.length}`;
      conditions.push(`(empno ILIKE ${p} OR lastname ILIKE ${p} OR firstname ILIKE ${p} OR (firstname || ' ' || lastname) ILIKE ${p} OR (lastname || ', ' || firstname) ILIKE ${p})`);
    }
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await pool.query(
      `SELECT empno, lastname, firstname, gender, birthdate, hiredate, sepdate,
              COALESCE(NULLIF(status, ''), CASE WHEN sepdate IS NOT NULL THEN 'Inactive' ELSE 'Active' END) AS status,
              stamp
       FROM employee
       ${whereClause}
       ORDER BY empno ASC`,
      params
    );
    return result.rows.map(employeeRowToRecord);
  }

  const needle = normalizedSearch.toLowerCase();
  return inMemoryEmployees
    .filter((emp) => {
      const empStatus = emp.status || (emp.sepdate ? 'Inactive' : 'Active');
      if (normalizedStatus !== 'All' && empStatus.toLowerCase() !== normalizedStatus.toLowerCase()) {
        return false;
      }
      if (normalizedGender && VALID_GENDERS.includes(normalizedGender)) {
        if (String(emp.gender || '').trim().toUpperCase() !== normalizedGender) {
          return false;
        }
      }
      if (needle) {
        const haystack = `${emp.empno} ${emp.firstname} ${emp.lastname} ${emp.lastname}, ${emp.firstname}`.toLowerCase();
        if (!haystack.includes(needle)) {
          return false;
        }
      }
      return true;
    })
    .sort((a, b) => a.empno.localeCompare(b.empno))
    .map((emp) => ({ ...emp }));
}

async function getEmployeeByNo(empno) {
  const normalized = normalizeEmpNo(empno);
  if (!normalized) {
    return null;
  }

  if (dbStatus === 'connected') {
    const result = await pool.query(
      `SELECT empno, lastname, firstname, gender, birthdate, hiredate, sepdate,
              COALESCE(NULLIF(status, ''), CASE WHEN sepdate IS NOT NULL THEN 'Inactive' ELSE 'Active' END) AS status,
              stamp
       FROM employee
       WHERE UPPER(empno) = $1
       LIMIT 1`,
      [normalized]
    );
    return result.rows[0] ? employeeRowToRecord(result.rows[0]) : null;
  }

  const found = inMemoryEmployees.find((item) => normalizeEmpNo(item.empno) === normalized);
  return found ? { ...found } : null;
}

function nextEmpNo(existingNumbers) {
  let maxNumber = 0;
  for (const code of existingNumbers) {
    const match = /^(\d+)$/.exec(String(code || '').trim());
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (parsed > maxNumber) {
        maxNumber = parsed;
      }
    }
  }
  return String(maxNumber + 1).padStart(5, '0');
}

async function createEmployee({ empno = '', lastname, firstname, gender, birthdate, hiredate }) {
  const explicitNo = normalizeEmpNo(empno);
  const normalizedLast = String(lastname || '').trim();
  const normalizedFirst = String(firstname || '').trim();
  const normalizedGender = String(gender || '').trim().toUpperCase();
  const normalizedBirth = formatOptionalDate(birthdate);
  const normalizedHire = formatOptionalDate(hiredate);

  if (dbStatus === 'connected') {
    let targetNo = explicitNo;
    if (!targetNo) {
      const existing = await pool.query('SELECT empno FROM employee');
      targetNo = nextEmpNo(existing.rows.map((row) => row.empno));
    } else {
      const duplicate = await pool.query('SELECT 1 FROM employee WHERE UPPER(empno) = $1 LIMIT 1', [targetNo]);
      if (duplicate.rows.length > 0) {
        const error = new Error(`Employee number ${targetNo} already exists.`);
        error.code = 'DUPLICATE_EMPLOYEE';
        throw error;
      }
    }

    const result = await pool.query(
      `INSERT INTO employee (empno, lastname, firstname, gender, birthdate, hiredate, sepdate, status, stamp)
       VALUES ($1, $2, $3, $4, $5, $6, NULL, 'Active', NOW())
       RETURNING empno, lastname, firstname, gender, birthdate, hiredate, sepdate,
                 COALESCE(status, 'Active') AS status, stamp`,
      [targetNo, normalizedLast, normalizedFirst, normalizedGender, normalizedBirth, normalizedHire]
    );
    return employeeRowToRecord(result.rows[0]);
  }

  const targetNo = explicitNo || nextEmpNo(inMemoryEmployees.map((item) => item.empno));
  const duplicate = inMemoryEmployees.some((item) => normalizeEmpNo(item.empno) === targetNo);
  if (duplicate) {
    const error = new Error(`Employee number ${targetNo} already exists.`);
    error.code = 'DUPLICATE_EMPLOYEE';
    throw error;
  }

  const record = {
    empno: targetNo,
    lastname: normalizedLast,
    firstname: normalizedFirst,
    gender: normalizedGender,
    birthdate: normalizedBirth,
    hiredate: normalizedHire,
    sepdate: null,
    status: 'Active',
    stamp: new Date().toISOString()
  };
  inMemoryEmployees.push(record);
  return { ...record };
}

async function updateEmployee(empno, { lastname, firstname, gender, birthdate, hiredate }) {
  const normalizedNo = normalizeEmpNo(empno);
  const normalizedLast = String(lastname || '').trim();
  const normalizedFirst = String(firstname || '').trim();
  const normalizedGender = String(gender || '').trim().toUpperCase();
  const normalizedBirth = formatOptionalDate(birthdate);
  const normalizedHire = formatOptionalDate(hiredate);

  if (dbStatus === 'connected') {
    const result = await pool.query(
      `UPDATE employee
       SET lastname = $2,
           firstname = $3,
           gender = $4,
           birthdate = $5,
           hiredate = $6,
           stamp = NOW()
       WHERE UPPER(empno) = $1
       RETURNING empno, lastname, firstname, gender, birthdate, hiredate, sepdate,
                 COALESCE(NULLIF(status, ''), CASE WHEN sepdate IS NOT NULL THEN 'Inactive' ELSE 'Active' END) AS status,
                 stamp`,
      [normalizedNo, normalizedLast, normalizedFirst, normalizedGender, normalizedBirth, normalizedHire]
    );
    return result.rows[0] ? employeeRowToRecord(result.rows[0]) : null;
  }

  const target = inMemoryEmployees.find((item) => normalizeEmpNo(item.empno) === normalizedNo);
  if (!target) {
    return null;
  }
  target.lastname = normalizedLast;
  target.firstname = normalizedFirst;
  target.gender = normalizedGender;
  target.birthdate = normalizedBirth;
  target.hiredate = normalizedHire;
  target.stamp = new Date().toISOString();
  return { ...target };
}

async function setEmployeeStatus(empno, status, sepdate = null) {
  const normalizedNo = normalizeEmpNo(empno);
  const isInactive = String(status || '').trim().toLowerCase() === 'inactive';
  const normalizedStatus = isInactive ? 'Inactive' : 'Active';
  const finalSepDate = isInactive
    ? (formatOptionalDate(sepdate) || new Date().toISOString().slice(0, 10))
    : null;

  if (dbStatus === 'connected') {
    const result = await pool.query(
      `UPDATE employee
       SET status = $2,
           sepdate = $3,
           stamp = NOW()
       WHERE UPPER(empno) = $1
       RETURNING empno, lastname, firstname, gender, birthdate, hiredate, sepdate,
                 COALESCE(status, 'Active') AS status, stamp`,
      [normalizedNo, normalizedStatus, finalSepDate]
    );
    return result.rows[0] ? employeeRowToRecord(result.rows[0]) : null;
  }

  const target = inMemoryEmployees.find((item) => normalizeEmpNo(item.empno) === normalizedNo);
  if (!target) {
    return null;
  }
  target.status = normalizedStatus;
  target.sepdate = finalSepDate;
  target.stamp = new Date().toISOString();
  return { ...target };
}

function jobHistoryRowToRecord(row) {
  return {
    empno: row.empno,
    jobcode: String(row.jobcode || '').trim().toUpperCase(),
    effdate: formatOptionalDate(row.effdate),
    salary: Number(row.salary),
    deptcode: String(row.deptcode || '').trim().toUpperCase()
  };
}

async function listJobHistory(empno) {
  const normalizedNo = normalizeEmpNo(empno);

  if (dbStatus === 'connected') {
    const result = await pool.query(
      `SELECT empno, jobcode, effdate, salary, deptcode
       FROM jobhistory
       WHERE UPPER(empno) = $1
       ORDER BY effdate DESC, jobcode ASC`,
      [normalizedNo]
    );
    return result.rows.map(jobHistoryRowToRecord);
  }

  return inMemoryJobHistory
    .filter((entry) => normalizeEmpNo(entry.empno) === normalizedNo)
    .sort((a, b) => b.effdate.localeCompare(a.effdate))
    .map((entry) => ({ ...entry }));
}

async function addJobHistory(empno, { jobcode, effdate, salary, deptcode }) {
  const normalizedNo = normalizeEmpNo(empno);
  const normalizedJob = String(jobcode || '').trim().toUpperCase();
  const normalizedDept = String(deptcode || '').trim().toUpperCase();
  const targetDate = formatOptionalDate(effdate);
  const numericSalary = Number(Number(salary).toFixed(2));

  if (dbStatus === 'connected') {
    const duplicate = await pool.query(
      'SELECT 1 FROM jobhistory WHERE UPPER(empno) = $1 AND effdate = $2 LIMIT 1',
      [normalizedNo, targetDate]
    );
    if (duplicate.rows.length > 0) {
      const error = new Error(`A job history entry already exists for ${normalizedNo} on ${targetDate}.`);
      error.code = 'DUPLICATE_JOB_HISTORY';
      throw error;
    }

    const result = await pool.query(
      `INSERT INTO jobhistory (empno, jobcode, effdate, salary, deptcode)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING empno, jobcode, effdate, salary, deptcode`,
      [normalizedNo, normalizedJob, targetDate, numericSalary, normalizedDept]
    );
    return jobHistoryRowToRecord(result.rows[0]);
  }

  const duplicate = inMemoryJobHistory.some(
    (entry) => normalizeEmpNo(entry.empno) === normalizedNo && entry.effdate === targetDate
  );
  if (duplicate) {
    const error = new Error(`A job history entry already exists for ${normalizedNo} on ${targetDate}.`);
    error.code = 'DUPLICATE_JOB_HISTORY';
    throw error;
  }

  const record = {
    empno: normalizedNo,
    jobcode: normalizedJob,
    effdate: targetDate,
    salary: numericSalary,
    deptcode: normalizedDept
  };
  inMemoryJobHistory.push(record);
  return { ...record };
}

async function updateJobHistory(empno, effdate, { jobcode, effdate: newEffdate, salary, deptcode }) {
  const normalizedNo = normalizeEmpNo(empno);
  const oldDate = formatOptionalDate(effdate);
  const targetDate = formatOptionalDate(newEffdate) || oldDate;
  const normalizedJob = String(jobcode || '').trim().toUpperCase();
  const normalizedDept = String(deptcode || '').trim().toUpperCase();
  const numericSalary = Number(Number(salary).toFixed(2));

  if (dbStatus === 'connected') {
    if (targetDate !== oldDate) {
      const duplicate = await pool.query(
        'SELECT 1 FROM jobhistory WHERE UPPER(empno) = $1 AND effdate = $2 LIMIT 1',
        [normalizedNo, targetDate]
      );
      if (duplicate.rows.length > 0) {
        const error = new Error(`A job history entry already exists for ${normalizedNo} on ${targetDate}.`);
        error.code = 'DUPLICATE_JOB_HISTORY';
        throw error;
      }
    }

    const result = await pool.query(
      `UPDATE jobhistory
       SET jobcode = $3,
           effdate = $4,
           salary = $5,
           deptcode = $6
       WHERE UPPER(empno) = $1 AND effdate = $2
       RETURNING empno, jobcode, effdate, salary, deptcode`,
      [normalizedNo, oldDate, normalizedJob, targetDate, numericSalary, normalizedDept]
    );
    return result.rows[0] ? jobHistoryRowToRecord(result.rows[0]) : null;
  }

  const target = inMemoryJobHistory.find(
    (entry) => normalizeEmpNo(entry.empno) === normalizedNo && entry.effdate === oldDate
  );
  if (!target) {
    return null;
  }
  if (targetDate !== oldDate) {
    const duplicate = inMemoryJobHistory.some(
      (entry) => normalizeEmpNo(entry.empno) === normalizedNo && entry.effdate === targetDate
    );
    if (duplicate) {
      const error = new Error(`A job history entry already exists for ${normalizedNo} on ${targetDate}.`);
      error.code = 'DUPLICATE_JOB_HISTORY';
      throw error;
    }
  }
  target.jobcode = normalizedJob;
  target.effdate = targetDate;
  target.salary = numericSalary;
  target.deptcode = normalizedDept;
  return { ...target };
}

async function deleteJobHistory(empno, effdate) {
  const normalizedNo = normalizeEmpNo(empno);
  const targetDate = formatOptionalDate(effdate);

  if (dbStatus === 'connected') {
    const result = await pool.query(
      `DELETE FROM jobhistory
       WHERE UPPER(empno) = $1 AND effdate = $2
       RETURNING empno, jobcode, effdate, salary, deptcode`,
      [normalizedNo, targetDate]
    );
    return result.rows[0] ? jobHistoryRowToRecord(result.rows[0]) : null;
  }

  const index = inMemoryJobHistory.findIndex(
    (entry) => normalizeEmpNo(entry.empno) === normalizedNo && entry.effdate === targetDate
  );
  if (index === -1) {
    return null;
  }
  const [removed] = inMemoryJobHistory.splice(index, 1);
  return { ...removed };
}

module.exports = {
  pool,
  connectDatabase,
  initializeDatabase,
  getDbStatus,
  listUsers,
  listManagedUsers,
  getUserById,
  getUserByEmail,
  createUser,
  ensureAdminUser,
  ensureSuperAdminUser,
  updateManagedUser,
  setUserBlocked,
  updateUserPassword,
  createPasswordResetToken,
  deletePasswordResetTokens,
  resetPasswordWithToken,
  createSession,
  getSession,
  deleteSession,
  updateUserStatus,
  approvePendingUser,
  setUserRole,
  setUserPermissions,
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
  getCurrentPrice,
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
};
