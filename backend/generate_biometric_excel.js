const xlsx = require('xlsx');
const path = require('path');

// June 2026 dates (1 to 30)
const year = 2026;
const month = 6;
const numDays = 30;

const data = [];
// Headers for Biometric Import
data.push(['Employee Code', 'Punch Date', 'Punch Time', 'Punch Type', 'Device ID']);

for (let d = 1; d <= numDays; d++) {
  const dateStr = `${year}-06-${String(d).padStart(2, '0')}`;
  const dateObj = new Date(year, month - 1, d);
  const day = dateObj.getDay();
  const isWeekend = (day === 0 || day === 6);

  // EMP001: Perfect Attendance (Mon-Fri)
  if (!isWeekend) {
    data.push(['EMP001', dateStr, '09:00:00', 'IN', 'MAIN_DOOR']);
    data.push(['EMP001', dateStr, '18:00:00', 'OUT', 'MAIN_DOOR']);
  }

  // EMP002: Missing Attendance (Only punches first 15 working days)
  if (!isWeekend && d <= 19) {
    data.push(['EMP002', dateStr, '09:00:00', 'IN', 'MAIN_DOOR']);
    data.push(['EMP002', dateStr, '18:00:00', 'OUT', 'MAIN_DOOR']);
  }

  // EMP003: Half Day / Late (First 3 days late, then normal)
  if (!isWeekend) {
    if (d <= 3) {
      data.push(['EMP003', dateStr, '10:30:00', 'IN', 'MAIN_DOOR']);
      data.push(['EMP003', dateStr, '14:00:00', 'OUT', 'MAIN_DOOR']);
    } else {
      data.push(['EMP003', dateStr, '09:00:00', 'IN', 'MAIN_DOOR']);
      data.push(['EMP003', dateStr, '18:00:00', 'OUT', 'MAIN_DOOR']);
    }
  }

  // EMP004: Paid Leave simulation (Skip June 8-12)
  if (!isWeekend && (d < 8 || d > 12)) {
    data.push(['EMP004', dateStr, '09:00:00', 'IN', 'MAIN_DOOR']);
    data.push(['EMP004', dateStr, '18:00:00', 'OUT', 'MAIN_DOOR']);
  }

  // EMP005: Unpaid Leave simulation (Skip June 15-19)
  if (!isWeekend && (d < 15 || d > 19)) {
    data.push(['EMP005', dateStr, '09:00:00', 'IN', 'MAIN_DOOR']);
    data.push(['EMP005', dateStr, '18:00:00', 'OUT', 'MAIN_DOOR']);
  }



  // EMP007: Weekend Worker (Works every single day including weekends)
  data.push(['EMP007', dateStr, '09:00:00', 'IN', 'MAIN_DOOR']);
  data.push(['EMP007', dateStr, '18:00:00', 'OUT', 'MAIN_DOOR']);
}

const wb = xlsx.utils.book_new();
const ws = xlsx.utils.aoa_to_sheet(data);
xlsx.utils.book_append_sheet(wb, ws, 'Punch Logs');

const filePath = path.join(__dirname, 'QA_Biometric_Test_Data_June2026.xlsx');
xlsx.writeFile(wb, filePath);
console.log(`Biometric Excel file successfully created at: ${filePath}`);
