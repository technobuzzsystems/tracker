/**
 * Test Excel Generator for Attendance Import
 * Run: node create-test-excels.js
 * Creates 4 test Excel files in C:\Users\PRITI\Desktop\AttendanceTests\
 */

const xlsx = require('xlsx');
const path = require('path');
const fs = require('fs');

const outDir = path.join('C:\\Users\\PRITI\\Desktop', 'AttendanceTests');
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

function saveWorkbook(wb, filename) {
  const filePath = path.join(outDir, filename);
  xlsx.writeFile(wb, filePath);
  console.log(`✅ Created: ${filePath}`);
}

function makeSheet(rows) {
  const headers = ['Employee Code', 'Attendance Date', 'Status', 'Check In', 'Check Out', 'Remarks'];
  const data = [headers, ...rows];
  return xlsx.utils.aoa_to_sheet(data);
}

// ─── TEST 1: All valid rows ───────────────────────────────────────────────────
// Expected result: All 3 rows imported. Imported=3, Skipped=0, Failed=0
{
  const wb = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(wb, makeSheet([
    ['EMP001', '2026-07-01', 'present', '09:00', '18:00', 'On Time'],
    ['EMP002', '2026-07-01', 'absent',  '',      '',      'Sick Leave'],
    ['EMP003', '2026-07-01', 'half_day','09:00', '13:00', 'Half Day'],
  ]), 'Attendance Data');
  saveWorkbook(wb, 'TEST1_all_valid.xlsx');
}

// ─── TEST 2: Unknown Employee Code ────────────────────────────────────────────
// Expected result: EMP999 row shows "Employee Code EMP999 not found" in preview.
//                  EMP001 & EMP002 import successfully. Imported=2, Failed=1
{
  const wb = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(wb, makeSheet([
    ['EMP001', '2026-07-02', 'present', '09:00', '18:00', 'On Time'],
    ['EMP999', '2026-07-02', 'present', '09:00', '18:00', 'Should Fail - no such employee'],
    ['EMP002', '2026-07-02', 'absent',  '',      '',      'Sick'],
  ]), 'Attendance Data');
  saveWorkbook(wb, 'TEST2_unknown_employee.xlsx');
}

// ─── TEST 3: Duplicate Attendance ─────────────────────────────────────────────
// Upload TEST1 first, then upload this file.
// EMP001 on 2026-07-01 will already exist → should be SKIPPED (not abort).
// EMP001 on 2026-07-03 is new → should be IMPORTED.
// Expected: Imported=1, Skipped=1, Failed=0
{
  const wb = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(wb, makeSheet([
    ['EMP001', '2026-07-01', 'present', '09:00', '18:00', 'Duplicate - should skip'],
    ['EMP001', '2026-07-03', 'present', '09:30', '18:30', 'New record - should import'],
  ]), 'Attendance Data');
  saveWorkbook(wb, 'TEST3_duplicate_skip.xlsx');
}

// ─── TEST 4: Mixed - valid + invalid + duplicate ──────────────────────────────
// Run AFTER TEST1 is imported.
// Row 1: EMP001 on 2026-07-01 → duplicate → skipped at preview/confirm
// Row 2: EMP999 → unknown employee → failed at preview
// Row 3: EMP002 on 2026-07-04 → valid → imported
// Row 4: EMP003 on 2026-07-04 → valid → imported
// Expected: Imported=2, Skipped=1(duplicate), Failed=2(EMP999 + EMP001 duplicate)
{
  const wb = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(wb, makeSheet([
    ['EMP001', '2026-07-01', 'present', '09:00', '18:00', 'DUPLICATE'],
    ['EMP999', '2026-07-04', 'present', '09:00', '18:00', 'INVALID EMPLOYEE'],
    ['EMP002', '2026-07-04', 'absent',  '',      '',      'Valid'],
    ['EMP003', '2026-07-04', 'half_day','09:00', '13:00', 'Valid'],
  ]), 'Attendance Data');
  saveWorkbook(wb, 'TEST4_mixed_all_cases.xlsx');
}

console.log('\n📁 All test files saved to: C:\\Users\\PRITI\\Desktop\\AttendanceTests\\');
console.log('\nTest Order:');
console.log('  1. TEST1_all_valid.xlsx           → Expect: Imported=3, Skipped=0, Failed=0');
console.log('  2. TEST2_unknown_employee.xlsx     → Expect: Preview shows "Employee Code EMP999 not found"');
console.log('  3. TEST3_duplicate_skip.xlsx       → Upload AFTER Test 1. Expect: Imported=1, Skipped=1');
console.log('  4. TEST4_mixed_all_cases.xlsx      → Upload AFTER Test 1. Expect: Imported=2, Skipped=1, Failed=2');
