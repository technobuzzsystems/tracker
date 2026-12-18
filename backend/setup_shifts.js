const bcrypt = require('bcrypt');
const db = require('./src/config/database');

async function setupTestAccounts() {
  try {
    const password = 'Admin@123';
    const hash = await bcrypt.hash(password, 10);

    console.log('=== SETTING UP ALL TEST ACCOUNTS ===');
    console.log('Password for all accounts:', password);

    // Reset all role-based accounts
    const accounts = [
      'superadmin@payroll.com',
      'companyadmin@default.com',
      'branchadmin@default.com',
      'sakshivadak@gmail.com',
      'admin@company.com',
      'james.smith@example.com',
    ];

    for (const email of accounts) {
      const res = await db.query(
        'UPDATE users SET password_hash = $1, is_active = true WHERE email = $2 RETURNING id, email',
        [hash, email]
      );
      if (res.rows[0]) {
        console.log(`✅ Reset password for: ${email}`);
      } else {
        console.log(`⚠️  User not found: ${email}`);
      }
    }

    // Now create the shifts and employee_shifts tables
    console.log('\n=== CREATING SHIFT TABLES ===');

    await db.query(`
      CREATE TABLE IF NOT EXISTS shifts (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
        branch_id UUID REFERENCES branches(id) ON DELETE SET NULL,
        name VARCHAR(100) NOT NULL,
        shift_type VARCHAR(50) NOT NULL DEFAULT 'general',
        start_time TIME NOT NULL,
        end_time TIME NOT NULL,
        break_duration_minutes INTEGER NOT NULL DEFAULT 60,
        weekly_off TEXT[] NOT NULL DEFAULT ARRAY['sunday'],
        grace_time_minutes INTEGER NOT NULL DEFAULT 15,
        overtime_enabled BOOLEAN NOT NULL DEFAULT false,
        overtime_after_minutes INTEGER DEFAULT 0,
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_by UUID REFERENCES users(id),
        updated_by UUID REFERENCES users(id),
        deleted_at TIMESTAMPTZ DEFAULT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    console.log('✅ Created shifts table');

    await db.query(`
      CREATE TABLE IF NOT EXISTS employee_shifts (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
        shift_id UUID NOT NULL REFERENCES shifts(id) ON DELETE CASCADE,
        effective_from DATE NOT NULL,
        effective_to DATE,
        assigned_by UUID REFERENCES users(id),
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    console.log('✅ Created employee_shifts table');

    await db.query(`
      CREATE INDEX IF NOT EXISTS idx_shifts_company ON shifts(company_id);
      CREATE INDEX IF NOT EXISTS idx_shifts_branch ON shifts(branch_id);
      CREATE INDEX IF NOT EXISTS idx_employee_shifts_employee ON employee_shifts(employee_id);
      CREATE INDEX IF NOT EXISTS idx_employee_shifts_shift ON employee_shifts(shift_id);
    `);
    console.log('✅ Created indexes');

    // Seed a few default shifts for the existing company
    const companyRes = await db.query('SELECT id FROM companies LIMIT 1');
    const companyId = companyRes.rows[0]?.id;
    const superAdminRes = await db.query("SELECT id FROM users WHERE email='superadmin@payroll.com' LIMIT 1");
    const superAdminId = superAdminRes.rows[0]?.id;

    if (companyId && superAdminId) {
      const existing = await db.query('SELECT COUNT(*) as cnt FROM shifts WHERE company_id=$1', [companyId]);
      if (parseInt(existing.rows[0].cnt) === 0) {
        await db.query(`
          INSERT INTO shifts (company_id, name, shift_type, start_time, end_time, break_duration_minutes, weekly_off, grace_time_minutes, overtime_enabled, created_by, updated_by)
          VALUES
            ($1, 'General Shift',  'general', '09:00', '18:00', 60, ARRAY['sunday'], 15, false, $2, $2),
            ($1, 'Morning Shift',  'morning', '06:00', '14:00', 30, ARRAY['sunday'], 10, false, $2, $2),
            ($1, 'Evening Shift',  'evening', '14:00', '22:00', 30, ARRAY['sunday'], 10, false, $2, $2),
            ($1, 'Night Shift',    'night',   '22:00', '06:00', 30, ARRAY['sunday'], 10, true,  $2, $2)
        `, [companyId, superAdminId]);
        console.log('✅ Seeded 4 default shifts (General, Morning, Evening, Night)');
      } else {
        console.log('ℹ️  Shifts already exist, skipping seed');
      }
    }

    console.log('\n=== SETUP COMPLETE ===');
    process.exit(0);
  } catch (err) {
    console.error('Error:', err.message);
    console.error(err.stack);
    process.exit(1);
  }
}

setupTestAccounts();
