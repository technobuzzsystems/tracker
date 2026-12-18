const xlsx = require('xlsx');
const fs = require('fs');

const requiredColumns = [
  'Employee Code',
  'Attendance Date',
  'Status'
];
const optionalColumns = ['Check In', 'Check Out', 'Remarks'];

const wb = xlsx.utils.book_new();

// Attendance Data Sheet
const wsData = [
  requiredColumns.concat(optionalColumns),
  ['EMP001', '2026-07-01', 'present', '09:00', '18:00', 'On time'],
  ['EMP002', '2026-07-01', 'absent', '', '', 'Sick leave'],
  ['EMP001', '2026-07-02', 'present', '09:00', '18:00', 'On time'],
  ['EMP003', '2026-07-01', 'half_day', '09:00', '13:00', 'Doctor appointment'],
  ['EMP004', '2026-07-01', 'on_leave', '', '', 'Approved leave'],
  
  // Duplicate for testing the skip functionality mentioned by user
  ['EMP001', '2026-07-01', 'present', '09:00', '18:00', 'Duplicate record test'],
];
const ws = xlsx.utils.aoa_to_sheet(wsData);
xlsx.utils.book_append_sheet(wb, ws, 'Attendance Data');

const filePath = 'C:\\Users\\PRITI\\Desktop\\Sample_Attendance.xlsx';
xlsx.writeFile(wb, filePath);
console.log('File created at ' + filePath);
