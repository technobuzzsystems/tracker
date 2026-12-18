const db = require('../../config/database');
const AppError = require('../../utils/AppError');

exports.createCycle = async (data, userId) => {
  const { companyId, name, startDate, endDate } = data;
  const result = await db.query(
    `INSERT INTO performance_cycles (company_id, name, start_date, end_date) 
     VALUES ($1, $2, $3, $4) RETURNING *`,
    [companyId, name, startDate, endDate]
  );
  return result.rows[0];
};

exports.getAllCycles = async (companyId) => {
  const result = await db.query(
    `SELECT * FROM performance_cycles WHERE company_id = $1 AND deleted_at IS NULL ORDER BY created_at DESC`,
    [companyId || null]
  );
  return result.rows;
};

exports.createKPI = async (data, userId) => {
  const { companyId, name, weight, description } = data;
  const result = await db.query(
    `INSERT INTO performance_kpis (company_id, name, weight, description) 
     VALUES ($1, $2, $3, $4) RETURNING *`,
    [companyId, name, weight, description]
  );
  return result.rows[0];
};

exports.getAllKPIs = async (companyId) => {
  const result = await db.query(
    `SELECT * FROM performance_kpis WHERE company_id = $1 AND deleted_at IS NULL ORDER BY created_at DESC`,
    [companyId || null]
  );
  return result.rows;
};

exports.assignKPIs = async (data, userId) => {
  let { employeeId, cycleId, kpiIds } = data;
  
  if (!employeeId || !cycleId || !kpiIds || !kpiIds.length) {
    throw new AppError('Employee ID, Cycle ID, and at least one KPI are required', 400);
  }
  
  // If the user typed an emp_code (e.g. EMP001) instead of a UUID, resolve the UUID first
  if (employeeId && !employeeId.includes('-')) {
    const empLookup = await db.query(`SELECT id FROM employees WHERE employee_code = $1`, [employeeId]);
    if (!empLookup.rows.length) {
      throw new AppError(`Employee with code ${employeeId} not found`, 404);
    }
    employeeId = empLookup.rows[0].id;
  }

  // 1. Check if employee_performance exists for this cycle, if not create it
  let perfResult = await db.query(
    `SELECT id FROM employee_performances WHERE employee_id = $1 AND cycle_id = $2`,
    [employeeId || null, cycleId || null]
  );
  
  let performanceId;
  if (perfResult.rows.length === 0) {
    const insertPerf = await db.query(
      `INSERT INTO employee_performances (employee_id, cycle_id) VALUES ($1, $2) RETURNING id`,
      [employeeId, cycleId]
    );
    performanceId = insertPerf.rows[0].id;
  } else {
    performanceId = perfResult.rows[0].id;
  }

  // 2. Insert KPIs
  for (const kpiId of kpiIds) {
    await db.query(
      `INSERT INTO employee_kpis (performance_id, kpi_id) VALUES ($1, $2) ON CONFLICT (performance_id, kpi_id) DO NOTHING`,
      [performanceId, kpiId]
    );
  }
  
  return { message: 'KPIs assigned successfully', performanceId };
};

exports.getCompanyDashboard = async (companyId, cycleId) => {
  let cycleCondition = cycleId ? `AND ep.cycle_id = '${cycleId}'` : '';
  
  const totalEmployeesRes = await db.query(`SELECT COUNT(*) as total FROM employees WHERE company_id = $1 AND deleted_at IS NULL`, [companyId || null]);
  
  const reviewedRes = await db.query(`
    SELECT COUNT(*) as count, AVG(final_rating) as avg_rating 
    FROM employee_performances ep 
    JOIN employees e ON ep.employee_id = e.id 
    WHERE e.company_id = $1 AND ep.status = 'APPROVED' ${cycleCondition}
  `, [companyId || null]);

  const pendingRes = await db.query(`
    SELECT COUNT(*) as count 
    FROM employee_performances ep 
    JOIN employees e ON ep.employee_id = e.id 
    WHERE e.company_id = $1 AND ep.status != 'APPROVED' ${cycleCondition}
  `, [companyId || null]);

  return {
    totalEmployees: parseInt(totalEmployeesRes.rows[0].total) || 0,
    reviewedEmployees: parseInt(reviewedRes.rows[0].count) || 0,
    pendingReviews: parseInt(pendingRes.rows[0].count) || 0,
    averageRating: parseFloat(reviewedRes.rows[0].avg_rating) || 0,
  };
};

exports.getCompanyPendingReviews = async (companyId, cycleId) => {
  let cycleCondition = cycleId ? `AND ep.cycle_id = '${cycleId}'` : '';
  
  const result = await db.query(`
    SELECT e.first_name, e.last_name, e.employee_code as emp_code, ep.id as performance_id, ep.status, ep.branch_rating
    FROM employee_performances ep 
    JOIN employees e ON ep.employee_id = e.id 
    WHERE e.company_id = $1 AND ep.status = 'PENDING_COMPANY_REVIEW' ${cycleCondition}
  `, [companyId || null]);

  return result.rows;
};

exports.submitFinalReview = async (data, userId) => {
  const { performanceId, finalRating, status, increment, bonus, promotion } = data;
  
  // 1. Update performance record
  const result = await db.query(
    `UPDATE employee_performances 
     SET final_rating = $1, status = $2, company_review_submitted_at = CURRENT_TIMESTAMP,
         increment_percent = $3, bonus_amount = $4
     WHERE id = $5 RETURNING *`,
    [finalRating, status, increment || 0, bonus || 0, performanceId]
  );
  
  // If approved, process payroll integrations
  if (status === 'APPROVED' && result.rows.length > 0) {
    const perf = result.rows[0];
    const employeeId = perf.employee_id;
    
    // Process Increment
    if (increment && Number(increment) > 0) {
      const incrementFactor = 1 + (Number(increment) / 100);
      
      // Update employee base salary
      await db.query(
        `UPDATE employees SET base_salary = base_salary * $1 WHERE id = $2`,
        [incrementFactor, employeeId]
      );
      
      // Update salary structure basic component
      await db.query(
        `UPDATE salary_structures SET basic = basic * $1, updated_at = CURRENT_TIMESTAMP WHERE employee_id = $2`,
        [incrementFactor, employeeId]
      );
    }
    
    // Process Bonus
    if (bonus && Number(bonus) > 0) {
      // 1. Get or create Performance Bonus component
      let compRes = await db.query(`SELECT id FROM salary_components WHERE name = 'Performance Bonus' AND type = 'earning' LIMIT 1`);
      let bonusCompId;
      if (compRes.rows.length > 0) {
        bonusCompId = compRes.rows[0].id;
      } else {
        const insertRes = await db.query(
          `INSERT INTO salary_components (name, type, company_id, is_active) VALUES ('Performance Bonus', 'earning', (SELECT company_id FROM employees WHERE id = $1 LIMIT 1), true) RETURNING id`,
          [employeeId]
        );
        bonusCompId = insertRes.rows[0].id;
      }

      const ssResult = await db.query(`SELECT earnings FROM salary_structures WHERE employee_id = $1`, [employeeId]);
      if (ssResult.rows.length > 0) {
        let earnings = ssResult.rows[0].earnings;
        if (typeof earnings === 'string') earnings = JSON.parse(earnings);
        if (!earnings) earnings = {};
        
        earnings[bonusCompId] = (Number(earnings[bonusCompId]) || 0) + Number(bonus);
        
        await db.query(
          `UPDATE salary_structures SET earnings = $1, updated_at = CURRENT_TIMESTAMP WHERE employee_id = $2`,
          [JSON.stringify(earnings), employeeId]
        );
      }
    }
  }
  
  return result.rows[0];
};

exports.getBranchDashboard = async (branchId, cycleId) => {
  let cycleCondition = cycleId ? `AND ep.cycle_id = '${cycleId}'` : '';
  
  const reviewedRes = await db.query(`
    SELECT COUNT(*) as count, AVG(branch_rating) as avg_rating 
    FROM employee_performances ep 
    JOIN employees e ON ep.employee_id = e.id 
    WHERE e.branch_id = $1 AND ep.status IN ('PENDING_COMPANY_REVIEW', 'APPROVED') ${cycleCondition}
  `, [branchId]);

  const pendingRes = await db.query(`
    SELECT COUNT(*) as count 
    FROM employee_performances ep 
    JOIN employees e ON ep.employee_id = e.id 
    WHERE e.branch_id = $1 AND ep.status = 'PENDING_BRANCH_REVIEW' ${cycleCondition}
  `, [branchId]);

  return {
    reviewedEmployees: parseInt(reviewedRes.rows[0].count) || 0,
    pendingReviews: parseInt(pendingRes.rows[0].count) || 0,
    averageRating: parseFloat(reviewedRes.rows[0].avg_rating) || 0,
  };
};

exports.getBranchEmployees = async (branchId, cycleId, createdBy = null) => {
  const result = await db.query(`
    SELECT e.id, e.first_name, e.last_name, e.employee_code as emp_code, ep.id as performance_id, ep.status, ep.branch_rating
    FROM employees e
    LEFT JOIN employee_performances ep ON e.id = ep.employee_id AND ($2::uuid IS NULL OR ep.cycle_id = $2)
    WHERE e.branch_id = $1 AND e.deleted_at IS NULL AND ($3::uuid IS NULL OR e.created_by = $3)
  `, [branchId, cycleId || null, createdBy || null]);
  
  return result.rows;
};

exports.getEmployeePerformanceDetails = async (performanceId, branchId) => {
  // Validate branch auth
  const perfResult = await db.query(
    `SELECT ep.*, e.first_name, e.last_name, e.employee_code
     FROM employee_performances ep
     JOIN employees e ON ep.employee_id = e.id
     WHERE ep.id = $1 AND e.branch_id = $2`,
    [performanceId, branchId]
  );
  if (!perfResult.rows.length) throw new AppError('Performance record not found or access denied', 404);
  const performance = perfResult.rows[0];

  const reviewResult = await db.query(
    `SELECT * FROM performance_self_reviews WHERE performance_id = $1`,
    [performanceId]
  );
  const selfReview = reviewResult.rows.length ? reviewResult.rows[0] : null;

  const kpis = await db.query(
    `SELECT ek.kpi_id, ek.branch_admin_rating, ek.branch_admin_comments, pk.name, pk.weight, pk.description 
     FROM employee_kpis ek
     JOIN performance_kpis pk ON ek.kpi_id = pk.id
     WHERE ek.performance_id = $1`,
    [performanceId]
  );

  return { performance, selfReview, kpis: kpis.rows };
};

exports.submitBranchReview = async (data, userId) => {
  const { performanceId, branchRating, kpiRatings } = data;
  
  const perfResult = await db.query(`SELECT status FROM employee_performances WHERE id = $1`, [performanceId]);
  if (!perfResult.rows.length) throw new AppError('Performance record not found', 404);
  
  // Update KPI ratings
  if (kpiRatings && Array.isArray(kpiRatings)) {
    for (const item of kpiRatings) {
      await db.query(
        `UPDATE employee_kpis SET branch_admin_rating = $1, branch_admin_comments = $2 WHERE performance_id = $3 AND kpi_id = $4`,
        [item.rating, item.comments, performanceId, item.kpiId]
      );
    }
  }

  // Update overall performance
  const result = await db.query(
    `UPDATE employee_performances 
     SET branch_rating = $1, status = 'PENDING_COMPANY_REVIEW', branch_review_submitted_at = CURRENT_TIMESTAMP
     WHERE id = $2 RETURNING *`,
    [branchRating, performanceId]
  );
  
  return result.rows[0];
};

exports.getMyGoals = async (userId, cycleId) => {
  // 1. Resolve employee.id from user.id
  const empRes = await db.query(`SELECT id FROM employees WHERE user_id = $1`, [userId]);
  if (!empRes.rows.length) return { performance: null, kpis: [] };
  const employeeId = empRes.rows[0].id;

  const perfResult = await db.query(
    `SELECT ep.id, ep.status, ep.final_rating, ep.branch_rating, ep.cycle_id, pc.name as cycle_name, pc.end_date as cycle_end_date, ep.increment_percent, ep.bonus_amount 
     FROM employee_performances ep
     JOIN performance_cycles pc ON ep.cycle_id = pc.id
     WHERE ep.employee_id = $1 AND ($2::uuid IS NULL OR ep.cycle_id = $2)
     ORDER BY ep.created_at DESC`,
    [employeeId, cycleId || null]
  );
  
  if (!perfResult.rows.length) return { performance: null, kpis: [] };
  const performanceId = perfResult.rows[0].id;
  
  const kpis = await db.query(
    `SELECT ek.kpi_id, ek.branch_admin_rating, ek.branch_admin_comments, pk.name, pk.weight, pk.description 
     FROM employee_kpis ek
     JOIN performance_kpis pk ON ek.kpi_id = pk.id
     WHERE ek.performance_id = $1`,
    [performanceId]
  );
  
  return { performance: perfResult.rows[0], kpis: kpis.rows };
};

exports.submitSelfReview = async (userId, data) => {
  const { cycleId, achievements, challenges, learning, futureGoals, comments } = data;
  
  // 1. Resolve employee.id from user.id
  const empRes = await db.query(`SELECT id FROM employees WHERE user_id = $1`, [userId]);
  if (!empRes.rows.length) throw new AppError('Employee not found for this user', 404);
  const employeeId = empRes.rows[0].id;

  const perfResult = await db.query(
    `SELECT id, status FROM employee_performances WHERE employee_id = $1 AND ($2::uuid IS NULL OR cycle_id = $2)`,
    [employeeId, cycleId || null]
  );
  if (!perfResult.rows.length) throw new AppError('Performance record not found', 404);
  const performanceId = perfResult.rows[0].id;
  
  if (perfResult.rows[0].status !== 'PENDING_SELF_REVIEW') {
    throw new AppError('Self review already submitted or not in correct state', 400);
  }

  // Insert or update self review
  await db.query(
    `INSERT INTO performance_self_reviews (performance_id, achievements, challenges, learning, future_goals, comments)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (performance_id) DO UPDATE SET 
       achievements = EXCLUDED.achievements,
       challenges = EXCLUDED.challenges,
       learning = EXCLUDED.learning,
       future_goals = EXCLUDED.future_goals,
       comments = EXCLUDED.comments`,
    [performanceId, achievements, challenges, learning, futureGoals, comments]
  );

  // Update status
  const updatePerf = await db.query(
    `UPDATE employee_performances 
     SET status = 'PENDING_BRANCH_REVIEW', self_review_submitted_at = CURRENT_TIMESTAMP
     WHERE id = $1 RETURNING *`,
    [performanceId]
  );
  
  return updatePerf.rows[0];
};

exports.getMyPerformanceHistory = async (employeeId) => {
  const result = await db.query(
    `SELECT ep.*, pc.name as cycle_name, pc.start_date, pc.end_date 
     FROM employee_performances ep
     JOIN performance_cycles pc ON ep.cycle_id = pc.id
     WHERE ep.employee_id = $1 AND ep.status = 'APPROVED'
     ORDER BY pc.end_date DESC`,
    [employeeId]
  );
  return result.rows;
};
