const { Pool } = require('pg');
const pool = new Pool({ database: 'payroll_db', password: 'root', user: 'postgres', port: 5432 });

async function testUpdate() {
  try {
    const id = '6d879b7d-943e-4662-9e18-b67a7c377416';
    const status = 'approved';
    const result = await pool.query(
        'UPDATE tax_declarations SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *',
        [status, id]
    );
    console.log(JSON.stringify(result.rows, null, 2));
    process.exit(0);
  } catch(e) {
    console.error(e);
    process.exit(1);
  }
}
testUpdate();
