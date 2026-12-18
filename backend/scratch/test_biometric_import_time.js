const xlsx = require('xlsx');
const db = require('../src/config/database');
const { previewBiometricImport } = require('../src/modules/attendance/biometric.import.service');

async function test() {
  const user = await db.query("SELECT id FROM users LIMIT 1");
  const userId = user.rows[0].id;

  const wb = xlsx.utils.book_new();
  const wsData = [
    ['Employee Code', 'Punch Date', 'Punch Time', 'Punch Type', 'Device ID'],
    ['EMP002', '17/06/2026', '09:00:00', 'IN', 'DEV_MAIN'],
    ['EMP002', '17/06/2026', 0.6666666666666666, 'OUT', 'DEV_MAIN'] // Excel time fraction for 16:00:00
  ];
  const ws = xlsx.utils.aoa_to_sheet(wsData);
  xlsx.utils.book_append_sheet(wb, ws, 'Punch Logs');

  const fileBuffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });

  try {
    const result = await previewBiometricImport(fileBuffer, 'TC09_Early_Exit.xlsx', userId);
    console.log('IMPORT PREVIEW SUCCESS!');
    console.log('Total Rows:', result.totalRows);
    console.log('Valid Rows:', result.validRows);
    console.log('Invalid Rows:', result.invalidRows);
    console.log('Processed Rows:', JSON.stringify(result.rows, null, 2));
  } catch (err) {
    console.error('ERROR:', err);
  }
}

test();
