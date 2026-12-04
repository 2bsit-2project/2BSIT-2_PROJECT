const {
  pool,
  getDbStatus,
  listCustomers,
  listEmployees,
  listProducts,
  getCurrentPrice
} = require('./db');
const { DEFAULT_SALES, DEFAULT_SALE_DETAILS, DEFAULT_PAYMENTS } = require('./sales-seed');

const inMemorySales = DEFAULT_SALES.map((sale) => ({ ...sale }));
const inMemorySaleDetails = DEFAULT_SALE_DETAILS.map((detail) => ({ ...detail }));
const inMemoryPayments = DEFAULT_PAYMENTS.map((payment) => ({ ...payment }));

function normalizeTransNo(value) {
  return String(value || '').trim().toUpperCase();
}

function normalizeProdCode(value) {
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

function roundMoney(value) {
  return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;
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

async function getPriceAsOf(prodcode, asOfDate) {
  const code = normalizeProdCode(prodcode);
  const dateStr = normalizeDate(asOfDate);
  if (!code) {
    return null;
  }
  const entry = await getCurrentPrice(code, dateStr || undefined);
  if (!entry || entry.currentPrice === null || entry.currentPrice === undefined) {
    return null;
  }
  return {
    effdate: entry.priceEffDate,
    prodcode: code,
    unitprice: Number(entry.currentPrice)
  };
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

async function updateSale(transno, payload = {}) {
  const normalized = normalizeTransNo(transno);
  const existing = await getSaleByNo(normalized);
  if (!existing) {
    return null;
  }
  if (existing.status !== 'Active') {
    const error = new Error('Deleted sales cannot be edited. Restore the sale first.');
    error.code = 'INVALID_SALE';
    throw error;
  }

  const salesdate = payload.salesdate ? normalizeDate(payload.salesdate) : existing.salesdate;
  const custno = payload.custno ? String(payload.custno).trim().toUpperCase() : existing.custno;
  const empno = payload.empno ? String(payload.empno).trim().toUpperCase() : existing.empno;

  if (!salesdate) {
    const error = new Error('Sales date must be in YYYY-MM-DD format.');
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

  const stamp = new Date().toISOString();
  if (isConnected()) {
    await pool.query(
      'UPDATE sales SET salesdate = $2, custno = $3, empno = $4, stamp = NOW() WHERE UPPER(transno) = $1',
      [normalized, salesdate, custno, empno]
    );
  } else {
    const target = inMemorySales.find((item) => normalizeTransNo(item.transno) === normalized);
    target.salesdate = salesdate;
    target.custno = custno;
    target.empno = empno;
    target.stamp = stamp;
  }

  return getSaleByNo(normalized);
}

async function setSaleStatus(transno, nextStatus) {
  const normalized = normalizeTransNo(transno);
  const status = String(nextStatus || '').trim() === 'Deleted' ? 'Deleted' : 'Active';
  const existing = await getSaleByNo(normalized);
  if (!existing) {
    return null;
  }

  const stamp = new Date().toISOString();
  if (isConnected()) {
    await pool.query(
      'UPDATE sales SET status = $2, stamp = NOW() WHERE UPPER(transno) = $1',
      [normalized, status]
    );
  } else {
    const target = inMemorySales.find((item) => normalizeTransNo(item.transno) === normalized);
    target.status = status;
    target.stamp = stamp;
  }

  return getSaleByNo(normalized);
}

async function listSaleDetails(transno) {
  const normalized = normalizeTransNo(transno);
  const sale = await getSaleByNo(normalized);
  if (!sale) {
    return null;
  }

  let rawDetails;
  if (isConnected()) {
    const result = await pool.query(
      'SELECT transno, prodcode, quantity FROM salesdetail WHERE UPPER(transno) = $1 ORDER BY prodcode ASC',
      [normalized]
    );
    rawDetails = result.rows;
  } else {
    rawDetails = inMemorySaleDetails
      .filter((d) => normalizeTransNo(d.transno) === normalized)
      .sort((a, b) => a.prodcode.localeCompare(b.prodcode));
  }

  const products = await listProducts({ status: 'All' });
  const productMap = new Map(products.map((p) => [normalizeProdCode(p.prodcode), p]));

  const details = [];
  for (const row of rawDetails) {
    const prodcode = normalizeProdCode(row.prodcode);
    const quantity = Number(row.quantity);
    const product = productMap.get(prodcode);
    const priceEntry = await getPriceAsOf(prodcode, sale.salesdate);
    const unitprice = priceEntry ? priceEntry.unitprice : 0;
    const lineAmount = roundMoney(unitprice * quantity);
    details.push({
      transno: normalized,
      prodcode,
      description: product ? product.description : prodcode,
      unit: product ? product.unit : '',
      quantity,
      unitprice,
      priceEffDate: priceEntry ? priceEntry.effdate : null,
      lineAmount
    });
  }

  const saleTotal = roundMoney(details.reduce((sum, item) => sum + item.lineAmount, 0));
  return { sale, details, saleTotal };
}

async function addSaleDetail(transno, payload = {}) {
  const normalized = normalizeTransNo(transno);
  const prodcode = normalizeProdCode(payload.prodcode);
  const quantity = Number(payload.quantity);

  const sale = await getSaleByNo(normalized);
  if (!sale) {
    const error = new Error('Sale transaction not found.');
    error.code = 'NOT_FOUND';
    throw error;
  }
  if (sale.status !== 'Active') {
    const error = new Error('Cannot modify line items on a deleted sale.');
    error.code = 'INVALID_DETAIL';
    throw error;
  }
  if (!prodcode) {
    const error = new Error('Product code is required.');
    error.code = 'INVALID_DETAIL';
    throw error;
  }
  if (!Number.isFinite(quantity) || quantity <= 0) {
    const error = new Error('Quantity must be greater than zero.');
    error.code = 'INVALID_DETAIL';
    throw error;
  }

  const products = await listProducts({ status: 'All' });
  if (!products.some((p) => normalizeProdCode(p.prodcode) === prodcode)) {
    const error = new Error(`Product ${prodcode} was not found.`);
    error.code = 'INVALID_DETAIL';
    throw error;
  }

  if (isConnected()) {
    try {
      await pool.query(
        'INSERT INTO salesdetail (transno, prodcode, quantity) VALUES ($1, $2, $3)',
        [normalized, prodcode, quantity]
      );
    } catch (err) {
      if (err.code === '23505') {
        const dup = new Error(`Product ${prodcode} is already on transaction ${normalized}.`);
        dup.code = 'DUPLICATE_DETAIL';
        throw dup;
      }
      throw err;
    }
  } else {
    const exists = inMemorySaleDetails.some(
      (d) => normalizeTransNo(d.transno) === normalized && normalizeProdCode(d.prodcode) === prodcode
    );
    if (exists) {
      const dup = new Error(`Product ${prodcode} is already on transaction ${normalized}.`);
      dup.code = 'DUPLICATE_DETAIL';
      throw dup;
    }
    inMemorySaleDetails.push({ transno: normalized, prodcode, quantity });
  }

  const result = await listSaleDetails(normalized);
  return {
    detail: result.details.find((d) => d.prodcode === prodcode),
    saleTotal: result.saleTotal
  };
}

async function updateSaleDetail(transno, prodcode, payload = {}) {
  const normalized = normalizeTransNo(transno);
  const code = normalizeProdCode(prodcode);
  const quantity = Number(payload.quantity);

  const sale = await getSaleByNo(normalized);
  if (!sale) {
    const error = new Error('Sale transaction not found.');
    error.code = 'NOT_FOUND';
    throw error;
  }
  if (sale.status !== 'Active') {
    const error = new Error('Cannot modify line items on a deleted sale.');
    error.code = 'INVALID_DETAIL';
    throw error;
  }
  if (!Number.isFinite(quantity) || quantity <= 0) {
    const error = new Error('Quantity must be greater than zero.');
    error.code = 'INVALID_DETAIL';
    throw error;
  }

  if (isConnected()) {
    const result = await pool.query(
      'UPDATE salesdetail SET quantity = $3 WHERE UPPER(transno) = $1 AND UPPER(prodcode) = $2 RETURNING transno',
      [normalized, code, quantity]
    );
    if (!result.rows[0]) {
      return null;
    }
  } else {
    const target = inMemorySaleDetails.find(
      (d) => normalizeTransNo(d.transno) === normalized && normalizeProdCode(d.prodcode) === code
    );
    if (!target) {
      return null;
    }
    target.quantity = quantity;
  }

  const result = await listSaleDetails(normalized);
  return {
    detail: result.details.find((d) => d.prodcode === code),
    saleTotal: result.saleTotal
  };
}

async function deleteSaleDetail(transno, prodcode) {
  const normalized = normalizeTransNo(transno);
  const code = normalizeProdCode(prodcode);

  const sale = await getSaleByNo(normalized);
  if (!sale) {
    const error = new Error('Sale transaction not found.');
    error.code = 'NOT_FOUND';
    throw error;
  }
  if (sale.status !== 'Active') {
    const error = new Error('Cannot modify line items on a deleted sale.');
    error.code = 'INVALID_DETAIL';
    throw error;
  }

  if (isConnected()) {
    const result = await pool.query(
      'DELETE FROM salesdetail WHERE UPPER(transno) = $1 AND UPPER(prodcode) = $2 RETURNING transno, prodcode, quantity',
      [normalized, code]
    );
    if (!result.rows[0]) {
      return null;
    }
  } else {
    const index = inMemorySaleDetails.findIndex(
      (d) => normalizeTransNo(d.transno) === normalized && normalizeProdCode(d.prodcode) === code
    );
    if (index === -1) {
      return null;
    }
    inMemorySaleDetails.splice(index, 1);
  }

  const result = await listSaleDetails(normalized);
  return { deleted: { transno: normalized, prodcode: code }, saleTotal: result.saleTotal };
}

async function getNextOrNo() {
  if (isConnected()) {
    const result = await pool.query('SELECT orno FROM payment');
    return computeNextNumber('OR', result.rows.map((row) => row.orno), 6);
  }
  return computeNextNumber('OR', inMemoryPayments.map((payment) => payment.orno), 6);
}

async function listPayments(transno) {
  const normalized = normalizeTransNo(transno);
  const detailData = await listSaleDetails(normalized);
  if (!detailData) {
    return null;
  }

  let rawPayments;
  if (isConnected()) {
    const result = await pool.query(
      'SELECT orno, paydate, amount, transno FROM payment WHERE UPPER(transno) = $1 ORDER BY paydate ASC, orno ASC',
      [normalized]
    );
    rawPayments = result.rows;
  } else {
    rawPayments = inMemoryPayments
      .filter((p) => normalizeTransNo(p.transno) === normalized)
      .sort((a, b) => a.paydate.localeCompare(b.paydate) || a.orno.localeCompare(b.orno));
  }

  const payments = rawPayments.map((p) => ({
    orno: String(p.orno || '').trim().toUpperCase(),
    paydate: normalizeDate(p.paydate),
    amount: roundMoney(p.amount),
    transno: normalized
  }));
  const totalPaid = roundMoney(payments.reduce((sum, item) => sum + item.amount, 0));
  const balance = roundMoney(detailData.saleTotal - totalPaid);

  return {
    sale: detailData.sale,
    payments,
    saleTotal: detailData.saleTotal,
    totalPaid,
    balance
  };
}

async function addPayment(transno, payload = {}) {
  const normalized = normalizeTransNo(transno);
  const paydate = normalizeDate(payload.paydate);
  const amount = roundMoney(payload.amount);

  const sale = await getSaleByNo(normalized);
  if (!sale) {
    const error = new Error('Sale transaction not found.');
    error.code = 'NOT_FOUND';
    throw error;
  }
  if (sale.status !== 'Active') {
    const error = new Error('Cannot record payment on a deleted sale.');
    error.code = 'INVALID_PAYMENT';
    throw error;
  }
  if (!paydate) {
    const error = new Error('Payment date is required in YYYY-MM-DD format.');
    error.code = 'INVALID_PAYMENT';
    throw error;
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    const error = new Error('Payment amount must be greater than zero.');
    error.code = 'INVALID_PAYMENT';
    throw error;
  }

  const orno = await getNextOrNo();
  if (isConnected()) {
    await pool.query(
      'INSERT INTO payment (orno, paydate, amount, transno) VALUES ($1, $2, $3, $4)',
      [orno, paydate, amount, normalized]
    );
  } else {
    inMemoryPayments.push({ orno, paydate, amount, transno: normalized });
  }

  const updated = await listPayments(normalized);
  return {
    payment: updated.payments.find((p) => p.orno === orno),
    saleTotal: updated.saleTotal,
    totalPaid: updated.totalPaid,
    balance: updated.balance
  };
}

async function listTransactionBalances(filters = {}) {
  const custFilter = String(filters.custno || '').trim().toUpperCase();
  const sales = await listSales({
    search: filters.search,
    status: filters.status || 'Active'
  });
  const scoped = custFilter
    ? sales.filter((s) => s.custno === custFilter)
    : sales;

  const rows = [];
  for (const sale of scoped) {
    const payData = await listPayments(sale.transno);
    const saleTotal = payData ? payData.saleTotal : 0;
    const totalPaid = payData ? payData.totalPaid : 0;
    const balance = roundMoney(saleTotal - totalPaid);
    const paymentStatus = balance <= 0 && saleTotal > 0
      ? 'Paid'
      : totalPaid > 0
        ? 'Partial'
        : 'Unpaid';
    rows.push({
      ...sale,
      saleTotal,
      totalPaid,
      balance,
      paymentStatus
    });
  }
  return rows;
}

async function listCustomerBalances(filters = {}) {
  const search = String(filters.search || '').trim().toLowerCase();
  const [customers, txBalances] = await Promise.all([
    listCustomers({ status: 'All' }),
    listTransactionBalances({ status: 'Active' })
  ]);

  const map = new Map();
  for (const c of customers) {
    const custno = String(c.custno).toUpperCase();
    map.set(custno, {
      custno,
      custname: c.custname,
      transactionCount: 0,
      totalSales: 0,
      totalPaid: 0,
      balance: 0
    });
  }

  for (const tx of txBalances) {
    const entry = map.get(tx.custno) || {
      custno: tx.custno,
      custname: tx.custname,
      transactionCount: 0,
      totalSales: 0,
      totalPaid: 0,
      balance: 0
    };
    entry.transactionCount += 1;
    entry.totalSales = roundMoney(entry.totalSales + tx.saleTotal);
    entry.totalPaid = roundMoney(entry.totalPaid + tx.totalPaid);
    entry.balance = roundMoney(entry.totalSales - entry.totalPaid);
    map.set(tx.custno, entry);
  }

  let rows = [...map.values()].sort((a, b) => b.balance - a.balance || a.custno.localeCompare(b.custno));
  if (search) {
    rows = rows.filter((r) =>
      r.custno.toLowerCase().includes(search) || r.custname.toLowerCase().includes(search)
    );
  }
  return rows;
}

module.exports = {
  inMemorySales,
  inMemorySaleDetails,
  inMemoryPayments,
  normalizeTransNo,
  normalizeProdCode,
  normalizeDate,
  roundMoney,
  computeNextNumber,
  getNextTransNo,
  getNextOrNo,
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
};
