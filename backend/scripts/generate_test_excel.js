const xlsx = require('xlsx');
const path = require('path');

// 1. Generate Valid Test Data
const validData = [
  ['Employee Code', 'Punch Date', 'Punch Time', 'Punch Type', 'Device ID'],
  // Employee 1: Perfect 8 hours (09:00 to 17:00)
  ['EMP01', '2026-07-01', '09:00:00', 'IN', 'DEVICE_A'],
  ['EMP01', '2026-07-01', '17:00:00', 'OUT', 'DEVICE_A'],
  // Employee 1: Overtime (09:00 to 19:30 = 10.5 hours)
  ['EMP01', '2026-07-02', '09:00:00', 'IN', 'DEVICE_A'],
  ['EMP01', '2026-07-02', '19:30:00', 'OUT', 'DEVICE_A'],
  // Employee 2: Half Day (09:00 to 14:00 = 5 hours)
  ['EMP02', '2026-07-01', '09:00:00', 'IN', 'DEVICE_B'],
  ['EMP02', '2026-07-01', '14:00:00', 'OUT', 'DEVICE_B'],
  // Employee 2: Multiple IN/OUTs same day (09:00-12:00, 13:00-18:00 = 8 hours total)
  ['EMP02', '2026-07-02', '09:00:00', 'IN', 'DEVICE_B'],
  ['EMP02', '2026-07-02', '12:00:00', 'OUT', 'DEVICE_B'],
  ['EMP02', '2026-07-02', '13:00:00', 'IN', 'DEVICE_B'],
  ['EMP02', '2026-07-02', '18:00:00', 'OUT', 'DEVICE_B'],
];

const wbValid = xlsx.utils.book_new();
const wsValid = xlsx.utils.aoa_to_sheet(validData);
xlsx.utils.book_append_sheet(wbValid, wsValid, 'Punch Logs');
const validPath = path.join(__dirname, 'valid_punches_v2.xlsx');
xlsx.writeFile(wbValid, validPath);

// 2. Generate Invalid/Edge-Case Test Data
const invalidData = [
  ['Employee Code', 'Punch Date', 'Punch Time', 'Punch Type', 'Device ID'],
  // Missing Employee Code
  ['', '2026-07-01', '09:00:00', 'IN', 'DEVICE_A'],
  // Invalid Date format
  ['EMP01', '01-July-2026', '17:00:00', 'OUT', 'DEVICE_A'],
  // Invalid Time format
  ['EMP01', '2026-07-02', '9 AM', 'IN', 'DEVICE_A'],
  // Invalid Punch Type
  ['EMP02', '2026-07-01', '09:00:00', 'ENTER', 'DEVICE_B'],
  // Non-existent Employee Code (assuming EMP999 doesn't exist)
  ['EMP999', '2026-07-02', '09:00:00', 'IN', 'DEVICE_B'],
];

const wbInvalid = xlsx.utils.book_new();
const wsInvalid = xlsx.utils.aoa_to_sheet(invalidData);
xlsx.utils.book_append_sheet(wbInvalid, wsInvalid, 'Punch Logs');
const invalidPath = path.join(__dirname, 'invalid_punches_v2.xlsx');
xlsx.writeFile(wbInvalid, invalidPath);

console.log('Test Excel files generated successfully at:');
console.log(validPath);
console.log(invalidPath);
