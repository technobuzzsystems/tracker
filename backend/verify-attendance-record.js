const db = require('./src/config/database');

async function verifyRecord() {
  try {
    console.log('=== VERIFYING ATTENDANCE RECORD IN POSTGRESQL ===');
    const res = await db.query(`
      SELECT 
        a.id, 
        a.employee_id, 
        a.date::text AS date, 
        a.status, 
        a.check_in, 
        a.check_out, 
        a.remarks,
        e.employee_code,
        e.first_name,
        e.last_name
      FROM attendance a
      JOIN employees e ON a.employee_id = e.id
      WHERE a.employee_id = '12ebaf6a-2909-4a41-ae09-aa7bdb361530'
      ORDER BY a.created_at DESC
      LIMIT 1
    `);
    
    if (res.rows.length > 0) {
      console.log('Record found:', res.rows[0]);
    } else {
      console.log('No record found for employee_id: 12ebaf6a-2909-4a41-ae09-aa7bdb361530');
    }
    
    process.exit(0);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

verifyRecord();
