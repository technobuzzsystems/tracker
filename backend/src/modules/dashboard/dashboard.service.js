const db = require('../../config/database');
const AppError = require('../../utils/AppError');

const safeCount = async (sql, params = []) => {
  try {
    const { rows } = await db.query(sql, params);
    return parseInt(rows[0].total, 10);
  } catch (err) {
    if (err.code === '42P01' || err.code === '42703') return 0;
    throw err;
  }
};

const safeSum = async (sql, params = []) => {
  try {
    const { rows } = await db.query(sql, params);
    return parseFloat(rows[0].total || 0);
  } catch (err) {
    if (err.code === '42P01' || err.code === '42703') return 0;
    throw err;
  }
};

exports.getSummary = async (companyId = null) => {
  const currentMonth = new Date().toLocaleString('default', { month: 'long', year: 'numeric' });
  const lastUpdated = new Date().toISOString();
  const params = companyId ? [companyId] : [];
  const empFilter = companyId ? ' AND company_id = $1' : '';
  const empAliasFilter = companyId ? ' AND e.company_id = $1' : '';
  const runFilter = companyId ? ' AND company_id = $1' : '';
  const runAliasFilter = companyId ? ' AND r.company_id = $1' : '';

  const [
    totalEmployees,
    presentToday,
    employeesOnLeave,
    payrollRuns,
    payslipsGenerated,
    totalPayrollCost,
    missingSalaryStructure,
    pendingLeaveRequests,
    pendingAttendanceVerifications,
    absentToday,
    halfDayToday
  ] = await Promise.all([
    safeCount(`SELECT COUNT(*) AS total FROM employees WHERE deleted_at IS NULL AND status != 'terminated'${empFilter}`, params),
    safeCount(`SELECT COUNT(*) AS total FROM attendance a JOIN employees e ON a.employee_id = e.id WHERE a.date = CURRENT_DATE AND a.status = 'present'${empAliasFilter}`, params),
    safeCount(`SELECT COUNT(*) AS total FROM employees WHERE deleted_at IS NULL AND status = 'on_leave'${empFilter}`, params),
    safeCount(`SELECT COUNT(*) AS total FROM payroll_runs WHERE EXTRACT(MONTH FROM period_start) = EXTRACT(MONTH FROM CURRENT_DATE) AND EXTRACT(YEAR FROM period_start) = EXTRACT(YEAR FROM CURRENT_DATE)${runFilter}`, params),
    safeCount(`SELECT COUNT(*) AS total FROM payslips pr JOIN payroll_runs r ON pr.payroll_run_id = r.id WHERE EXTRACT(MONTH FROM r.period_start) = EXTRACT(MONTH FROM CURRENT_DATE)${runAliasFilter}`, params),
    safeSum(`SELECT SUM(net_salary) AS total FROM payslips pr JOIN payroll_runs r ON pr.payroll_run_id = r.id WHERE EXTRACT(MONTH FROM r.period_start) = EXTRACT(MONTH FROM CURRENT_DATE)${runAliasFilter}`, params),
    safeCount(`SELECT COUNT(*) AS total FROM employees e LEFT JOIN salary_structures ss ON e.id = ss.employee_id WHERE e.deleted_at IS NULL AND e.status != 'terminated' AND ss.id IS NULL${empAliasFilter}`, params),
    safeCount(`SELECT COUNT(*) AS total FROM leave_requests lr JOIN employees e ON lr.employee_id = e.id WHERE lr.status = 'pending'${empAliasFilter}`, params),
    safeCount(`SELECT COUNT(*) AS total FROM attendance a JOIN employees e ON a.employee_id = e.id WHERE a.verified = false AND a.date <= CURRENT_DATE${empAliasFilter}`, params),
    safeCount(`SELECT COUNT(*) AS total FROM attendance a JOIN employees e ON a.employee_id = e.id WHERE a.date = CURRENT_DATE AND a.status = 'absent'${empAliasFilter}`, params),
    safeCount(`SELECT COUNT(*) AS total FROM attendance a JOIN employees e ON a.employee_id = e.id WHERE a.date = CURRENT_DATE AND a.status = 'half_day'${empAliasFilter}`, params),
  ]);

  const totalDeductions = await safeSum(`SELECT SUM(pr.total_deductions) AS total FROM payslips pr JOIN payroll_runs r ON pr.payroll_run_id = r.id WHERE EXTRACT(MONTH FROM r.period_start) = EXTRACT(MONTH FROM CURRENT_DATE)${runAliasFilter}`, params);
  const grossSalary = totalPayrollCost + totalDeductions;

  return {
    info: {
      payrollMonth: currentMonth,
      lastUpdated
    },
    kpis: {
      totalEmployees,
      presentToday,
      employeesOnLeave,
      payrollRuns,
      payslipsGenerated,
      totalPayrollCost
    },
    alerts: {
      missingSalaryStructure,
      pendingLeaveRequests,
      pendingAttendanceVerifications
    },
    attendanceSummary: {
      present: presentToday,
      absent: absentToday,
      leave: employeesOnLeave,
      halfDay: halfDayToday,
      percentage: totalEmployees > 0 ? Math.round((presentToday / totalEmployees) * 100) : 0
    },
    payrollSummary: {
      processed: payslipsGenerated,
      gross: grossSalary,
      deductions: totalDeductions,
      net: totalPayrollCost
    },
    workflow: {
      // Basic heuristic for POC:
      employeeRecords: 'completed',
      attendanceImport: presentToday > 0 ? 'completed' : 'pending',
      attendanceVerification: pendingAttendanceVerifications > 0 ? 'pending' : (presentToday > 0 ? 'completed' : 'not_started'),
      leaveApproval: pendingLeaveRequests > 0 ? 'pending' : 'completed',
      salaryStructure: missingSalaryStructure > 0 ? 'pending' : 'completed',
      payrollProcessing: payrollRuns > 0 ? 'completed' : 'pending',
      payrollResults: payslipsGenerated > 0 ? 'completed' : 'not_started',
      payslipGeneration: payslipsGenerated > 0 ? 'completed' : 'not_started'
    }
  };
};

exports.getActivities = async () => {
  // Mock data-driven activities
  return [
    { id: 1, title: 'Payroll Run Created', description: 'Admin created a new payroll run for current month.', timestamp: new Date().toISOString(), icon: 'payments', color: 'info' },
    { id: 2, title: 'Employee Onboarded', description: 'A new employee was added to the IT department.', timestamp: new Date(Date.now() - 3600000).toISOString(), icon: 'person_add', color: 'primary' },
    { id: 3, title: 'Leave Request Approved', description: 'Sick leave approved for Jane Doe.', timestamp: new Date(Date.now() - 7200000).toISOString(), icon: 'check_circle', color: 'success' },
  ];
};

exports.getChartsData = async () => {
  let deptData = { labels: ['IT', 'HR', 'Finance', 'Sales'], data: [15, 5, 8, 12] };
  try {
    const { rows } = await db.query(`SELECT d.department_name, COUNT(e.id) as count FROM departments d LEFT JOIN employees e ON d.id = e.department_id GROUP BY d.department_name`);
    if (rows.length > 0) {
      deptData = {
        labels: rows.map(r => r.department_name),
        data: rows.map(r => parseInt(r.count, 10))
      };
    }
  } catch (e) {
    // Graceful fallback if tables missing
  }

  return {
    attendance: {
      labels: ['Present', 'Absent', 'Half Day', 'On Leave'],
      data: [85, 5, 2, 8]
    },
    payrollCost: {
      labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'],
      gross: [450000, 450000, 465000, 465000, 480000, 480000],
      net: [380000, 380000, 395000, 395000, 405000, 405000]
    },
    departmentDistribution: deptData
  };
};
