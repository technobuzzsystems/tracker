const db = require('./src/config/database');

async function testQuery() {
  try {
    const { rows: employees } = await db.query(
      `SELECT id, employee_code, first_name, last_name, status, deleted_at FROM employees`
    );
    console.log("Employees:", employees);

    const { rows: structures } = await db.query(
      `SELECT employee_id, basic FROM salary_structures`
    );
    console.log("Salary Structures:", structures);
  } catch (err) {
    console.error(err);
  }
  process.exit(0);
}

testQuery();
