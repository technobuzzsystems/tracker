const xlsx = require('xlsx');
const fs = require('fs');
const path = require('path');

const outputDir = path.join(__dirname, 'test_data', 'biometric_test_cases');
if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
}

const bioCols = ['Employee Code', 'Punch Date', 'Punch Time', 'Punch Type', 'Device ID'];

// All employees explicitly listed in the error + the two original test ones
const employees = [
  '002', 'EMP001', 'EMP002', 'EMP003', 'EMP004', 'EMP005', 
  'EMP007', 'EMP008', 'EMP01', 'EMP02', 'EMP4'
];

const endToEndData = [bioCols];

// Generate perfect attendance for ALL days in August (including weekends to satisfy calendar logic if holidays are missing)
for(let day=1; day<=31; day++) {
  const d = String(day).padStart(2, '0');
  const dateStr = `2026-08-${d}`;
  
  // Skip Sundays to simulate weekly off
  if (![2, 9, 16, 23, 30].includes(day)) {
    employees.forEach(emp => {
      endToEndData.push([emp, dateStr, '09:00:00', 'IN', 'MAIN']);
      endToEndData.push([emp, dateStr, '18:00:00', 'OUT', 'MAIN']);
    });
  }
}

const ws = xlsx.utils.aoa_to_sheet(endToEndData);
const wb = xlsx.utils.book_new();
xlsx.utils.book_append_sheet(wb, ws, 'Sheet1');
xlsx.writeFile(wb, path.join(outputDir, 'TC26_ALL_Employees_Perfect.xlsx'));

console.log('TC26 successfully generated for ALL employees!');
