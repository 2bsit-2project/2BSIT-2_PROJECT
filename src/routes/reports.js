const express = require('express');
const path = require('path');
const {
  listProducts,
  listEmployees,
  listDepartments,
  listJobs,
  listJobHistory
} = require('../config/db');
const {
  listSales,
  listSaleDetails,
  normalizeDate,
  roundMoney
} = require('../config/sales-db');

function parseTopN(value, fallback = 10) {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n) || n <= 0) {
    return fallback;
  }
  return Math.min(n, 100);
}

async function collectActiveSalesInRange(startDate, endDate) {
  const start = normalizeDate(startDate);
  const end = normalizeDate(endDate);
  const sales = await listSales({ status: 'Active' });
  const filtered = sales.filter((sale) => {
    if (start && sale.salesdate < start) return false;
    if (end && sale.salesdate > end) return false;
    return true;
  });

  const enriched = [];
  for (const sale of filtered) {
    const data = await listSaleDetails(sale.transno);
    if (data) {
      enriched.push({
        ...sale,
        details: data.details,
        saleTotal: data.saleTotal
      });
    }
  }
  return { start, end, sales: enriched };
}

function createReportsRouter({ requireAuthenticatedPage, requireDelegatedPermission, getUserPermissions }) {
  const router = express.Router();

  router.get('/reports', requireAuthenticatedPage, (req, res) => {
    const user = req.pageUser;
    const perms = getUserPermissions(user);
    const hasAnyReport = perms.some((p) => p.startsWith('reports.'));
    if (!['admin', 'superadmin'].includes(user.role) || !hasAnyReport) {
      return res.status(403).send('You do not have permission to open Reports.');
    }
    return res.sendFile(path.join(__dirname, '..', '..', 'public', 'reports.html'));
  });

  router.get('/api/reports/products', requireDelegatedPermission('reports.products'), async (req, res) => {
    try {
      const products = await listProducts({ status: req.query.status || 'All' });
      return res.json({
        title: 'Product Master List',
        generatedAt: new Date().toISOString(),
        rows: products
      });
    } catch (error) {
      return res.status(500).json({ message: 'Unable to generate Product Master List.', error: error.message });
    }
  });

  router.get('/api/reports/employees/active', requireDelegatedPermission('reports.active_employees'), async (req, res) => {
    try {
      const employees = await listEmployees({ status: 'Active' });
      return res.json({
        title: 'Active Employees',
        generatedAt: new Date().toISOString(),
        rows: employees
      });
    } catch (error) {
      return res.status(500).json({ message: 'Unable to generate Active Employees report.', error: error.message });
    }
  });

  router.get('/api/reports/employees/all', requireDelegatedPermission('reports.all_employees'), async (req, res) => {
    try {
      const employees = await listEmployees({ status: 'All' });
      return res.json({
        title: 'All Employees',
        generatedAt: new Date().toISOString(),
        rows: employees
      });
    } catch (error) {
      return res.status(500).json({ message: 'Unable to generate All Employees report.', error: error.message });
    }
  });

  router.get('/api/reports/employees/job-history', requireDelegatedPermission('reports.employee_job_history'), async (req, res) => {
    try {
      const filterEmpNo = String(req.query.empno || '').trim().toUpperCase();
      const [employees, departments, jobs] = await Promise.all([
        listEmployees({ status: 'All' }),
        listDepartments({ status: 'All' }),
        listJobs({ status: 'All' })
      ]);
      const deptMap = new Map(departments.map((d) => [String(d.deptcode).toUpperCase(), d.deptname]));
      const jobMap = new Map(jobs.map((j) => [String(j.jobcode).toUpperCase(), j.jobdesc]));
      const targetEmployees = filterEmpNo
        ? employees.filter((e) => String(e.empno).toUpperCase() === filterEmpNo)
        : employees;

      const rows = [];
      for (const emp of targetEmployees) {
        const history = await listJobHistory(emp.empno);
        const empName = [emp.firstname, emp.lastname].filter(Boolean).join(' ').trim();
        for (const entry of history) {
          const deptcode = String(entry.deptcode || '').toUpperCase();
          const jobcode = String(entry.jobcode || '').toUpperCase();
          rows.push({
            empno: emp.empno,
            empname: empName,
            effdate: entry.effdate,
            jobcode,
            jobdesc: jobMap.get(jobcode) || jobcode,
            deptcode,
            deptname: deptMap.get(deptcode) || deptcode,
            salary: Number(entry.salary || 0)
          });
        }
      }

      rows.sort((a, b) => a.empno.localeCompare(b.empno) || String(b.effdate).localeCompare(String(a.effdate)));

      return res.json({
        title: 'Employee Job History',
        generatedAt: new Date().toISOString(),
        rows
      });
    } catch (error) {
      return res.status(500).json({ message: 'Unable to generate Employee Job History report.', error: error.message });
    }
  });

  router.get('/api/reports/top-customers', requireDelegatedPermission('reports.top_customers'), async (req, res) => {
    try {
      const topN = parseTopN(req.query.topN, 10);
      const { start, end, sales } = await collectActiveSalesInRange(req.query.startDate, req.query.endDate);
      const totals = new Map();

      for (const sale of sales) {
        const current = totals.get(sale.custno) || {
          custno: sale.custno,
          custname: sale.custname,
          transactionCount: 0,
          totalSales: 0
        };
        current.transactionCount += 1;
        current.totalSales = roundMoney(current.totalSales + sale.saleTotal);
        totals.set(sale.custno, current);
      }

      const rows = [...totals.values()]
        .sort((a, b) => b.totalSales - a.totalSales || a.custno.localeCompare(b.custno))
        .slice(0, topN);

      return res.json({
        title: 'Top Customers',
        generatedAt: new Date().toISOString(),
        filters: { startDate: start || null, endDate: end || null, topN },
        rows
      });
    } catch (error) {
      return res.status(500).json({ message: 'Unable to generate Top Customers report.', error: error.message });
    }
  });

  router.get('/api/reports/top-products', requireDelegatedPermission('reports.top_products'), async (req, res) => {
    try {
      const topN = parseTopN(req.query.topN, 10);
      const { start, end, sales } = await collectActiveSalesInRange(req.query.startDate, req.query.endDate);
      const totals = new Map();

      for (const sale of sales) {
        for (const item of sale.details) {
          const current = totals.get(item.prodcode) || {
            prodcode: item.prodcode,
            description: item.description,
            unit: item.unit,
            totalQuantity: 0,
            totalRevenue: 0
          };
          current.totalQuantity = roundMoney(current.totalQuantity + item.quantity);
          current.totalRevenue = roundMoney(current.totalRevenue + item.lineAmount);
          totals.set(item.prodcode, current);
        }
      }

      const rows = [...totals.values()]
        .sort((a, b) => b.totalRevenue - a.totalRevenue || a.prodcode.localeCompare(b.prodcode))
        .slice(0, topN);

      return res.json({
        title: 'Top Products',
        generatedAt: new Date().toISOString(),
        filters: { startDate: start || null, endDate: end || null, topN },
        rows
      });
    } catch (error) {
      return res.status(500).json({ message: 'Unable to generate Top Products report.', error: error.message });
    }
  });

  router.get('/api/reports/top-sales', requireDelegatedPermission('reports.top_sales'), async (req, res) => {
    try {
      const topN = parseTopN(req.query.topN, 10);
      const { start, end, sales } = await collectActiveSalesInRange(req.query.startDate, req.query.endDate);

      const rows = sales
        .map((sale) => ({
          transno: sale.transno,
          salesdate: sale.salesdate,
          custno: sale.custno,
          custname: sale.custname,
          empno: sale.empno,
          empname: sale.empname,
          saleTotal: sale.saleTotal
        }))
        .sort((a, b) => b.saleTotal - a.saleTotal || a.transno.localeCompare(b.transno))
        .slice(0, topN);

      return res.json({
        title: 'Top Sales',
        generatedAt: new Date().toISOString(),
        filters: { startDate: start || null, endDate: end || null, topN },
        rows
      });
    } catch (error) {
      return res.status(500).json({ message: 'Unable to generate Top Sales report.', error: error.message });
    }
  });

  return router;
}

module.exports = {
  createReportsRouter
};
