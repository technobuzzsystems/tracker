const xlsx = require('xlsx');
const path = require('path');

// June 2026 dates (1 to 30)
const year = 2026;
const month = 6;
const numDays = 30;

const data = [];
// Headers
data.push(['Employee Code', 'Attendance Date', 'Status', 'Check In', 'Check Out', 'Remarks']);

for (let d = 1; d <= numDays; d++) {
  const dateStr = `${year}-06-${String(d).padStart(2, '0')}`;
  const dateObj = new Date(year, month - 1, d);
  const day = dateObj.getDay();
  const isWeekend = (day === 0 || day === 6);

  if (isWeekend) continue; // Skip weekends for punches

  // EMP001: Perfect Attendance
  data.push(['EMP001', dateStr, 'present', '09:00', '18:00', 'On time']);

  // EMP002: Missing Attendance
  // Provide punches only for the first 15 working days. (June 1-19 approximately)
  if (d <= 19) {
    data.push(['EMP002', dateStr, 'present', '09:00', '18:00', '']);
  }

  // EMP003: Half Day / Late
  // Make them late/half day for the first 3 days, present for the rest.
  if (d <= 3) {
    data.push(['EMP003', dateStr, 'half_day', '10:30', '14:00', 'Late Arrival, Early Exit']);
  } else {
    data.push(['EMP003', dateStr, 'present', '09:00', '18:00', '']);
  }

  // EMP004: Paid Leave
  // Punches for 17 days. Let's skip June 8-12 (5 days).
  if (d < 8 || d > 12) {
    data.push(['EMP004', dateStr, 'present', '09:00', '18:00', '']);
  }

  // EMP005: Unpaid Leave
  // Punches for 17 days. Let's skip June 15-19 (5 days).
  if (d < 15 || d > 19) {
    data.push(['EMP005', dateStr, 'present', '09:00', '18:00', '']);
  }

  // EMP006: Overtime Worker
  data.push(['EMP006', dateStr, 'present', '09:00', '21:00', 'Overtime']);

  // EMP007: Duplicate / Messy
  data.push(['EMP007', dateStr, 'present', '09:00', '18:00', '']);
  data.push(['EMP007', dateStr, 'present', '09:05', '18:02', 'Duplicate']);
}

const wb = xlsx.utils.book_new();
const ws = xlsx.utils.aoa_to_sheet(data);
xlsx.utils.book_append_sheet(wb, ws, 'Attendance Data');

const filePath = path.join(__dirname, 'QA_Test_Data_June2026.xlsx');
xlsx.writeFile(wb, filePath);
console.log(`Excel file successfully created at: ${filePath}`);
