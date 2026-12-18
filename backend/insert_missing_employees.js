require('dotenv').config({ path: './.env' });
const db = require('./src/config/database');
const crypto = require('crypto');

async function insertEmployees() {
  try {
    const roleRes = await db.query("SELECT id FROM roles WHERE name = 'Employee' LIMIT 1");
    let roleId = roleRes.rows[0]?.id;
    if (!roleId) {
       const roleResFallback = await db.query("SELECT id FROM roles LIMIT 1");
       roleId = roleResFallback.rows[0]?.id;
    }

    const deptRes = await db.query('SELECT id FROM departments LIMIT 1');
    const desigRes = await db.query('SELECT id FROM designations LIMIT 1');

    if (!roleId || !deptRes.rows[0] || !desigRes.rows[0]) {
      console.log('Missing required foreign keys. Cannot insert.');
      return;
    }

    const deptId = deptRes.rows[0].id;
    const desigId = desigRes.rows[0].id;

    const employeesToInsert = [
      { code: 'EMP001', first: 'John', last: 'Doe' },
      { code: 'EMP002', first: 'Jane', last: 'Smith' },
      { code: 'EMP003', first: 'Alice', last: 'Johnson' },
      { code: 'EMP004', first: 'Bob', last: 'Williams' },
      { code: 'EMP006', first: 'Charlie', last: 'Brown' },
    ];

    for (const emp of employeesToInsert) {
      const existing = await db.query('SELECT id FROM employees WHERE employee_code = $1', [emp.code]);
      if (existing.rows.length === 0) {
        
        // 1. Insert User
        const userId = crypto.randomUUID();
        const email = `${emp.first.toLowerCase()}.${emp.last.toLowerCase()}@example.com`;
        await db.query(`
          INSERT INTO users (id, role_id, email, password_hash, first_name, last_name, is_active)
          VALUES ($1, $2, $3, $4, $5, $6, true)
        `, [userId, roleId, email, 'dummy_hash', emp.first, emp.last]);

        // 2. Insert Employee
        const empId = crypto.randomUUID();
        await db.query(`
          INSERT INTO employees (
            id, user_id, department_id, designation_id, 
            employee_code, first_name, last_name, 
            hire_date, employment_type, salary_type, status
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        `, [
          empId, userId, deptId, desigId, 
          emp.code, emp.first, emp.last, 
          '2025-01-01', 'full_time', 'monthly', 'active'
        ]);
        console.log(`Inserted ${emp.code} (${emp.first} ${emp.last})`);
      } else {
        console.log(`${emp.code} already exists.`);
      }
    }

    console.log('\nAll missing employees have been successfully inserted!');
  } catch(e) {
    console.error(e);
  } finally {
    db.pool.end();
  }
}

insertEmployees();
