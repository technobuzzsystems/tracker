const xlsx = require('xlsx');
const { normalizeDate, isValidDate } = require('./src/modules/attendance/attendance.import.service.js');

console.log("=== NORMALIZATION TESTS ===");
console.log("Test 1 (YYYY-MM-DD):", normalizeDate("2026-07-01"));
console.log("Test 2 (Date Object):", normalizeDate(new Date("2026-07-01T00:00:00Z")));
console.log("Test 3 (Numeric Excel Serial 46205 - 2026-07-01):", normalizeDate(46205));
console.log("Test 4 (String Numeric Excel Serial '46205'):", normalizeDate("46205"));
console.log("Test 5 (Empty string):", normalizeDate(""));
console.log("Test 6 (Invalid Date string):", normalizeDate("not a date"));

const db = require('./src/config/database');
async function runTests() {
  try {
     console.log("\n=== DB API QUERY TEST ===");
     const res1 = await db.query(`
        SELECT 
          a.id, a.employee_id, a.date::text AS date, a.status, e.employee_code
        FROM attendance a
        JOIN employees e ON a.employee_id = e.id
        LIMIT 1
     `);
     console.log("getAllAttendance format:", res1.rows[0]);
  } catch (err) {
     console.error(err);
  } finally {
     process.exit(0);
  }
}

runTests();
