const xlsx = require('xlsx');
const path = require('path');
const fs = require('fs');

const outputDir = path.join(__dirname, 'test_data', 'attendance_templates');
if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
}

// 1. Biometric Template
const bioCols = ['Employee Code', 'Punch Date', 'Punch Time', 'Punch Type', 'Device ID'];
const wsBioData = [
  bioCols,
  ['EMP001', '2026-08-01', '09:00:15', 'IN', 'MAIN_DOOR'],
  ['EMP001', '2026-08-01', '18:00:00', 'OUT', 'MAIN_DOOR']
];
const wsBio = xlsx.utils.aoa_to_sheet(wsBioData);
const wbBio = xlsx.utils.book_new();
xlsx.utils.book_append_sheet(wbBio, wsBio, 'Biometric Template');
xlsx.writeFile(wbBio, path.join(outputDir, 'Template_Upload_Biometric.xlsx'));

// 2. Daily Summary Template
const summaryCols = ['Employee Code', 'Attendance Date', 'Status', 'Check In', 'Check Out', 'Remarks'];
const wsSummaryData = [
  summaryCols,
  ['EMP001', '2026-08-01', 'present', '09:00', '18:00', 'On time']
];
const wsSummary = xlsx.utils.aoa_to_sheet(wsSummaryData);
const wbSummary = xlsx.utils.book_new();
xlsx.utils.book_append_sheet(wbSummary, wsSummary, 'Daily Summary Template');
xlsx.writeFile(wbSummary, path.join(outputDir, 'Template_Daily_Attendance.xlsx'));

console.log('Templates created successfully in ' + outputDir);
