const { normalizeAttendanceDate } = require('./src/modules/attendance/attendance.import.service.js');

console.log("=== NORMALIZATION TESTS ===");
console.log("Test 1 (YYYY-MM-DD):", normalizeAttendanceDate("2026-07-01"));
console.log("Test 2 (Date Object):", normalizeAttendanceDate(new Date("2026-07-01T00:00:00Z")));
console.log("Test 3 (Numeric Excel Serial 46206 - 2026-07-02):", normalizeAttendanceDate(46206));
console.log("Test 4 (String Numeric Excel Serial '46206'):", normalizeAttendanceDate("46206"));
console.log("Test 5 (Empty string):", normalizeAttendanceDate(""));
console.log("Test 6 (Invalid Date string):", normalizeAttendanceDate("not a date"));
