const db = require('./src/config/database');

async function fixAdmins() {
  try {
    // Get the test company and branch
    const company = await db.query("SELECT id FROM companies WHERE name = 'Test Company' LIMIT 1");
    const branch = await db.query("SELECT id FROM branches WHERE branch_name = 'Pune' LIMIT 1");
    
    if (!company.rows[0] || !branch.rows[0]) {
      // Use whatever company exists
      const anyCompany = await db.query("SELECT id FROM companies LIMIT 1");
      const anyBranch = await db.query("SELECT id FROM branches WHERE deleted_at IS NULL LIMIT 1");
      console.log('Using:', anyCompany.rows[0]?.id, anyBranch.rows[0]?.id);
    }

    const companyId = company.rows[0]?.id || (await db.query("SELECT id FROM companies LIMIT 1")).rows[0]?.id;
    const branchId = branch.rows[0]?.id || (await db.query("SELECT id FROM branches WHERE deleted_at IS NULL LIMIT 1")).rows[0]?.id;

    console.log('Company ID:', companyId);
    console.log('Branch ID:', branchId);

    // Get the role IDs and department/designation
    const dept = await db.query("SELECT id FROM departments WHERE deleted_at IS NULL LIMIT 1");
    const desg = await db.query("SELECT id FROM designations WHERE deleted_at IS NULL LIMIT 1");

    const deptId = dept.rows[0]?.id;
    const desgId = desg.rows[0]?.id;

    // Admin users to fix
    const admins = [
      { email: 'companyadmin@default.com', code: 'CADM001' },
      { email: 'branchadmin@default.com', code: 'BADM001' },
    ];

    for (const admin of admins) {
      const userRes = await db.query('SELECT id FROM users WHERE email = $1', [admin.email]);
      if (!userRes.rows[0]) { console.log(`User ${admin.email} not found`); continue; }
      const userId = userRes.rows[0].id;

      // Check if employee already exists
      const empCheck = await db.query('SELECT id FROM employees WHERE user_id = $1', [userId]);
      if (empCheck.rows[0]) {
        // Update company_id and branch_id
        await db.query(
          'UPDATE employees SET company_id = $1, branch_id = $2 WHERE user_id = $3',
          [companyId, branchId, userId]
        );
        console.log(`✅ Updated employee record for ${admin.email} → company=${companyId}, branch=${branchId}`);
      } else {
        // Create employee record
        await db.query(`
          INSERT INTO employees (user_id, company_id, branch_id, employee_code, first_name, last_name,
            department_id, designation_id, hire_date, employment_type, salary_type, base_salary, status)
          SELECT $1, $2, $3, $4, u.first_name, u.last_name, $5, $6, '2026-01-01', 'full_time', 'monthly', 0, 'active'
          FROM users u WHERE u.id = $1
        `, [userId, companyId, branchId, admin.code, deptId, desgId]);
        console.log(`✅ Created employee record for ${admin.email}`);
      }
    }

    // Also link super admin
    const superRes = await db.query("SELECT id FROM users WHERE email = 'superadmin@payroll.com'");
    if (superRes.rows[0]) {
      const sCheck = await db.query('SELECT id FROM employees WHERE user_id = $1', [superRes.rows[0].id]);
      if (!sCheck.rows[0]) {
        await db.query(`
          INSERT INTO employees (user_id, company_id, branch_id, employee_code, first_name, last_name,
            department_id, designation_id, hire_date, employment_type, salary_type, base_salary, status)
          SELECT $1, $2, $3, 'SADM001', u.first_name, u.last_name, $4, $5, '2026-01-01', 'full_time', 'monthly', 0, 'active'
          FROM users u WHERE u.id = $1
        `, [superRes.rows[0].id, companyId, branchId, deptId, desgId]);
        console.log('✅ Created employee record for superadmin@payroll.com');
      } else {
        await db.query(
          'UPDATE employees SET company_id = $1, branch_id = $2 WHERE user_id = $3',
          [companyId, branchId, superRes.rows[0].id]
        );
        console.log('✅ Updated employee record for superadmin@payroll.com');
      }
    }

    // Also update the shifts to belong to the correct company
    const shiftsRes = await db.query('UPDATE shifts SET company_id = $1 WHERE deleted_at IS NULL RETURNING id, name', [companyId]);
    console.log(`\n✅ Updated ${shiftsRes.rowCount} shifts to company_id=${companyId}`);

    // Link james.smith (employee) too
    const jamesRes = await db.query("SELECT id FROM users WHERE email = 'james.smith@example.com'");
    if (jamesRes.rows[0]) {
      const jCheck = await db.query('SELECT id FROM employees WHERE user_id = $1', [jamesRes.rows[0].id]);
      if (jCheck.rows[0]) {
        await db.query(
          'UPDATE employees SET company_id = $1, branch_id = $2 WHERE user_id = $3',
          [companyId, branchId, jamesRes.rows[0].id]
        );
        console.log('✅ Updated james.smith company/branch');
      }
    }

    console.log('\n=== ADMIN FIX COMPLETE ===');
    process.exit(0);
  } catch (err) {
    console.error('Error:', err.message);
    console.error(err.stack);
    process.exit(1);
  }
}

fixAdmins();
