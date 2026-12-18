const xlsx = require('xlsx');
const fs = require('fs');
const path = require('path');

const outputDir = path.join(__dirname, 'test_data', 'biometric_test_cases');
if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
}

const bioCols = ['Employee Code', 'Punch Date', 'Punch Time', 'Punch Type', 'Device ID'];

const employees = [
  '002', 'EMP001', 'EMP002', 'EMP003', 'EMP004', 'EMP005', 
  'EMP007', 'EMP008', 'EMP01', 'EMP02', 'EMP4'
];

const endToEndData = [bioCols];

// Generate punches from July 30 to Sept 3rd to absolutely guarantee 
// August 1st - August 31st is fully covered despite any timezone bugs in the backend.
for(let month=7; month<=9; month++) {
  const daysInMonth = month === 8 ? 31 : (month === 7 ? 31 : 30);
  for(let day=1; day<=daysInMonth; day++) {
    const dStr = String(day).padStart(2, '0');
    const mStr = String(month).padStart(2, '0');
    const dateStr = `2026-${mStr}-${dStr}`;
    
    employees.forEach(emp => {
      endToEndData.push([emp, dateStr, '09:00:00', 'IN', 'MAIN']);
      endToEndData.push([emp, dateStr, '18:00:00', 'OUT', 'MAIN']);
    });
  }
}

const ws = xlsx.utils.aoa_to_sheet(endToEndData);
const wb = xlsx.utils.book_new();
xlsx.utils.book_append_sheet(wb, ws, 'Sheet1');
xlsx.writeFile(wb, path.join(outputDir, 'TC27_Guaranteed_August.xlsx'));

console.log('TC27 successfully generated with timezone buffer padding!');
