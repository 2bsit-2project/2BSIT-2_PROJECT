const express = require('express');
const path = require('path');
const {
  listProducts,
  listEmployees,
  listDepartments,
  listJobs,
  listJobHistory
} = require('../config/db');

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

  return router;
}

module.exports = {
  createReportsRouter
};
