const xlsx = require('xlsx');
const path = require('path');

// Generate Test Data specifically highlighting Phase 2 Processing Engine features
const data = [
  ['Employee Code', 'Punch Date', 'Punch Time', 'Punch Type', 'Device ID'],
  
  // CASE 1: Perfect Day (No Late, No Early Exit, exactly 9 hours, 1 hour OT)
  ['EMP01', '2026-08-01', '09:00:00', 'IN', 'DEVICE_A'],
  ['EMP01', '2026-08-01', '18:00:00', 'OUT', 'DEVICE_A'],

  // CASE 2: Late Arrival (Grace period is 15 mins, arriving at 09:20 is Late)
  // 09:20 to 18:00 = 8.66 hours (Present, Late Arrival)
  ['EMP01', '2026-08-02', '09:20:00', 'IN', 'DEVICE_A'],
  ['EMP01', '2026-08-02', '18:00:00', 'OUT', 'DEVICE_A'],

  // CASE 3: Early Exit (Shift ends at 18:00, leaving at 17:00 is Early Exit)
  // 09:00 to 17:00 = 8 hours (Present, Early Exit)
  ['EMP02', '2026-08-01', '09:00:00', 'IN', 'DEVICE_B'],
  ['EMP02', '2026-08-01', '17:00:00', 'OUT', 'DEVICE_B'],

  // CASE 4: Half Day (Working >= 4 hours but < 8 hours)
  // 09:00 to 13:30 = 4.5 hours (Half Day, Early Exit)
  ['EMP02', '2026-08-02', '09:00:00', 'IN', 'DEVICE_B'],
  ['EMP02', '2026-08-02', '13:30:00', 'OUT', 'DEVICE_B'],

  // CASE 5: Multiple Punches (Break Time handling + Overtime)
  // 09:00 to 13:00 (4h) AND 14:00 to 19:00 (5h) = 9 hours total (Present, 1 hr OT)
  ['EMP01', '2026-08-03', '09:00:00', 'IN', 'DEVICE_A'],
  ['EMP01', '2026-08-03', '13:00:00', 'OUT', 'DEVICE_A'],
  ['EMP01', '2026-08-03', '14:00:00', 'IN', 'DEVICE_A'],
  ['EMP01', '2026-08-03', '19:00:00', 'OUT', 'DEVICE_A'],
];

const wb = xlsx.utils.book_new();
const ws = xlsx.utils.aoa_to_sheet(data);
xlsx.utils.book_append_sheet(wb, ws, 'Punch Logs');

const outputPath = path.join(__dirname, 'phase2_test_punches.xlsx');
xlsx.writeFile(wb, outputPath);

console.log('Phase 2 Test Excel generated successfully at:');
console.log(outputPath);
