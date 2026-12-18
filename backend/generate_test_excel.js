const XLSX = require('xlsx');
const path = require('path');

const data = [
  { 'Employee Code': 'EMP4', 'Punch Date': '2026-09-01', 'Punch Time': '09:10:00', 'Punch Type': 'IN' },
  { 'Employee Code': 'EMP4', 'Punch Date': '2026-09-01', 'Punch Time': '18:00:00', 'Punch Type': 'OUT' },
  
  { 'Employee Code': 'EMP4', 'Punch Date': '2026-09-02', 'Punch Time': '09:00:00', 'Punch Type': 'IN' },
  { 'Employee Code': 'EMP4', 'Punch Date': '2026-09-02', 'Punch Time': '17:45:00', 'Punch Type': 'OUT' },
  
  { 'Employee Code': 'EMP4', 'Punch Date': '2026-09-03', 'Punch Time': '09:00:00', 'Punch Type': 'IN' },
  { 'Employee Code': 'EMP4', 'Punch Date': '2026-09-03', 'Punch Time': '19:30:00', 'Punch Type': 'OUT' },
  
  { 'Employee Code': 'EMP4', 'Punch Date': '2026-09-04', 'Punch Time': '09:00:00', 'Punch Type': 'IN' },
  { 'Employee Code': 'EMP4', 'Punch Date': '2026-09-04', 'Punch Time': '14:00:00', 'Punch Type': 'OUT' },
  
  { 'Employee Code': 'EMP4', 'Punch Date': '2026-09-06', 'Punch Time': '10:00:00', 'Punch Type': 'IN' }, // Sunday (Weekly Off by default)
  { 'Employee Code': 'EMP4', 'Punch Date': '2026-09-06', 'Punch Time': '15:00:00', 'Punch Type': 'OUT' },
];

const worksheet = XLSX.utils.json_to_sheet(data);
const workbook = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(workbook, worksheet, 'Attendance');

const filePath = path.join(__dirname, 'test_attendance_policy.xlsx');
XLSX.writeFile(workbook, filePath);

console.log('Test Excel file created at: ' + filePath);
