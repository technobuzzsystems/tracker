require('dotenv').config({ path: './.env' });
const db = require('./src/config/database');

async function checkEmployees() {
  try {
    const codesToCheck = ['EMP001', 'EMP002', 'EMP003', 'EMP004', 'EMP005', 'EMP006', 'EMP007'];
    
    const res = await db.query(
      `SELECT employee_code, first_name, last_name, status 
       FROM employees 
       WHERE employee_code = ANY($1) AND deleted_at IS NULL`,
      [codesToCheck]
    );

    const foundCodes = res.rows.map(row => row.employee_code);
    const missingCodes = codesToCheck.filter(code => !foundCodes.includes(code));

    console.log('--- Employee Check Results ---');
    console.log(`Found ${foundCodes.length} out of ${codesToCheck.length} test employees.`);
    
    if (res.rows.length > 0) {
      console.log('\nFound Employees:');
      console.table(res.rows);
    }

    if (missingCodes.length > 0) {
      console.log('\nMissing Employee Codes (You need to create these to test the Excel):');
      console.log(missingCodes.join(', '));
    } else {
      console.log('\nAll required employee codes are present in the database! You are ready to upload the Excel file.');
    }
    
  } catch (err) {
    console.error('Error querying database:', err);
  } finally {
    db.pool.end();
  }
}

checkEmployees();
