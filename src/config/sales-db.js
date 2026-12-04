const {
  pool,
  getDbStatus,
  listCustomers,
  listEmployees
} = require('./db');
const { DEFAULT_SALES } = require('./sales-seed');

const inMemorySales = DEFAULT_SALES.map((sale) => ({ ...sale }));

function normalizeTransNo(value) {
  return String(value || '').trim().toUpperCase();
}

function normalizeDate(value) {
  if (!value) {
    return '';
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  const str = String(value).trim();
  const match = str.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '';
}

function isConnected() {
  return getDbStatus().status === 'connected';
}

function computeNextNumber(prefix, existingCodes, padLength) {
  let max = 0;
  for (const code of existingCodes) {
    const match = String(code || '').toUpperCase().match(new RegExp(`^${prefix}(\\d+)$`));
    if (match) {
      const num = Number.parseInt(match[1], 10);
      if (num > max) {
        max = num;
      }
    }
  }
  return `${prefix}${String(max + 1).padStart(padLength, '0')}`;
}

async function getNextTransNo() {
  if (isConnected()) {
    const result = await pool.query('SELECT transno FROM sales');
    return computeNextNumber('TR', result.rows.map((row) => row.transno), 6);
  }
  return computeNextNumber('TR', inMemorySales.map((sale) => sale.transno), 6);
}

async function enrichSales(rows) {
  const [customers, employees] = await Promise.all([
    listCustomers({ status: 'All' }),
    listEmployees({ status: 'All' })
  ]);
  const customerMap = new Map(customers.map((c) => [String(c.custno).toUpperCase(), c.custname]));
  const employeeMap = new Map(
    employees.map((e) => [
      String(e.empno).toUpperCase(),
      [e.firstname, e.lastname].filter(Boolean).join(' ').trim()
    ])
  );

  return rows.map((row) => {
    const transno = normalizeTransNo(row.transno);
    const custno = String(row.custno || '').trim().toUpperCase();
    const empno = String(row.empno || '').trim().toUpperCase();
    return {
      transno,
      salesdate: normalizeDate(row.salesdate),
      custno,
      custname: customerMap.get(custno) || custno,
      empno,
      empname: employeeMap.get(empno) || empno,
      status: row.status || 'Active',
      stamp: row.stamp ? new Date(row.stamp).toISOString() : new Date().toISOString()
    };
  });
}

async function listSales(filters = {}) {
  const search = String(filters.search || '').trim().toLowerCase();
  const status = String(filters.status || '').trim();
  let rawRows;

  if (isConnected()) {
    const result = await pool.query(
      'SELECT transno, salesdate, custno, empno, status, stamp FROM sales ORDER BY transno DESC'
    );
    rawRows = result.rows;
  } else {
    rawRows = [...inMemorySales].sort((a, b) => b.transno.localeCompare(a.transno));
  }

  let items = await enrichSales(rawRows);

  if (status && status.toLowerCase() !== 'all') {
    items = items.filter((item) => item.status.toLowerCase() === status.toLowerCase());
  }

  if (search) {
    items = items.filter((item) =>
      item.transno.toLowerCase().includes(search)
      || item.custno.toLowerCase().includes(search)
      || item.custname.toLowerCase().includes(search)
      || item.empno.toLowerCase().includes(search)
      || item.empname.toLowerCase().includes(search)
      || item.salesdate.includes(search)
    );
  }

  return items;
}

async function getSaleByNo(transno) {
  const normalized = normalizeTransNo(transno);
  if (!normalized) {
    return null;
  }

  let raw = null;
  if (isConnected()) {
    const result = await pool.query(
      'SELECT transno, salesdate, custno, empno, status, stamp FROM sales WHERE UPPER(transno) = $1',
      [normalized]
    );
    raw = result.rows[0] || null;
  } else {
    raw = inMemorySales.find((item) => normalizeTransNo(item.transno) === normalized) || null;
  }

  if (!raw) {
    return null;
  }

  const [enriched] = await enrichSales([raw]);
  return enriched;
}

async function createSale(payload = {}) {
  const salesdate = normalizeDate(payload.salesdate);
  const custno = String(payload.custno || '').trim().toUpperCase();
  const empno = String(payload.empno || '').trim().toUpperCase();

  if (!salesdate) {
    const error = new Error('Sales date is required in YYYY-MM-DD format.');
    error.code = 'INVALID_SALE';
    throw error;
  }
  if (!custno) {
    const error = new Error('Customer is required.');
    error.code = 'INVALID_SALE';
    throw error;
  }
  if (!empno) {
    const error = new Error('Salesperson is required.');
    error.code = 'INVALID_SALE';
    throw error;
  }

  const [customers, employees] = await Promise.all([
    listCustomers({ status: 'All' }),
    listEmployees({ status: 'All' })
  ]);
  if (!customers.some((c) => String(c.custno).toUpperCase() === custno)) {
    const error = new Error(`Customer ${custno} was not found.`);
    error.code = 'INVALID_SALE';
    throw error;
  }
  if (!employees.some((e) => String(e.empno).toUpperCase() === empno)) {
    const error = new Error(`Salesperson ${empno} was not found.`);
    error.code = 'INVALID_SALE';
    throw error;
  }

  const transno = await getNextTransNo();
  const stamp = new Date().toISOString();

  if (isConnected()) {
    await pool.query(
      `INSERT INTO sales (transno, salesdate, custno, empno, status, stamp)
       VALUES ($1, $2, $3, $4, 'Active', NOW())`,
      [transno, salesdate, custno, empno]
    );
  } else {
    inMemorySales.push({
      transno,
      salesdate,
      custno,
      empno,
      status: 'Active',
      stamp
    });
  }

  return getSaleByNo(transno);
}

module.exports = {
  inMemorySales,
  normalizeTransNo,
  normalizeDate,
  computeNextNumber,
  getNextTransNo,
  listSales,
  getSaleByNo,
  createSale
};
