const db = require('./src/config/database');

async function check() {
  try {
    // Check all tables
    const tables = await db.query(`
      SELECT table_name FROM information_schema.tables 
      WHERE table_schema='public' 
      ORDER BY table_name
    `);
    console.log('All tables:', tables.rows.map(r => r.table_name));

    // Check shift tables
    const shiftTables = await db.query(`
      SELECT table_name FROM information_schema.tables 
      WHERE table_schema='public' AND table_name LIKE '%shift%'
    `);
    console.log('\nShift tables:', shiftTables.rows);

    // Check users with admin roles
    const adminUsers = await db.query(`
      SELECT u.id, u.email, u.first_name, u.last_name, r.name as role, u.is_active
      FROM users u
      JOIN roles r ON u.role_id = r.id
      WHERE r.name IN ('SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'Admin', 'HR')
      ORDER BY r.name
    `);
    console.log('\nAdmin/Staff Users:', JSON.stringify(adminUsers.rows, null, 2));

    process.exit(0);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}

check();
