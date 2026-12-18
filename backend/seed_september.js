const db = require('./src/config/database');

async function seedSeptemberAttendance() {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');

    console.log('Fetching active employees...');
    const { rows: employees } = await client.query("SELECT id, employee_code, first_name, last_name FROM employees WHERE status = 'active' AND deleted_at IS NULL");
    
    if (employees.length === 0) {
      console.log('No active employees found.');
      return;
    }
    
    console.log('Fetching admin user...');
    const { rows: users } = await client.query("SELECT id FROM users LIMIT 1");
    if (users.length === 0) throw new Error('No users found in database for created_by field');
    const adminUser = users[0];

    console.log(`Found ${employees.length} active employees. Generating perfect attendance for September 2026...`);

    const year = 2026;
    const month = 9; // September
    const daysInMonth = new Date(year, month, 0).getDate();
    
    let insertCount = 0;

    for (const emp of employees) {
      for (let d = 1; d <= daysInMonth; d++) {
        const dateObj = new Date(year, month - 1, d);
        const dayOfWeek = dateObj.getDay();
        
        const dateStr = `${year}-09-${String(d).padStart(2, '0')}`;
        
        let status = 'present';
        let workHours = 9.0; // Perfect 9 hours
        let checkIn = '09:00:00';
        let checkOut = '18:00:00';

        // Assuming Sundays (0) and Saturdays (6) are weekly offs as per standard policy
        if (dayOfWeek === 0 || dayOfWeek === 6) {
          status = 'weekly_off';
          workHours = 0;
          checkIn = null;
          checkOut = null;
        }

        // Delete any existing record for this date to avoid unique constraint violations
        await client.query(`DELETE FROM attendance WHERE employee_id = $1 AND date = $2`, [emp.id, dateStr]);

        // Insert new perfect record
        await client.query(
          `INSERT INTO attendance (
            employee_id, date, status, check_in, check_out, 
            work_hours, overtime_hours, created_by, updated_by
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8)`,
          [emp.id, dateStr, status, checkIn, checkOut, workHours, 0, adminUser.id]
        );
        insertCount++;
      }
    }

    await client.query('COMMIT');
    console.log(`Successfully generated ${insertCount} verified attendance records for September 2026!`);

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error seeding attendance:', error);
  } finally {
    client.release();
    process.exit();
  }
}

seedSeptemberAttendance();
