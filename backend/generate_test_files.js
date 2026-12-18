const xlsx = require('xlsx');
const fs = require('fs');
const path = require('path');

const outputDir = path.join(__dirname, 'test_data', 'biometric_test_cases');
if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
}

const bioCols = ['Employee Code', 'Punch Date', 'Punch Time', 'Punch Type', 'Device ID'];

const emp1 = 'EMP001';
const emp2 = 'EMP002';
const emp3 = 'EMP003';

function createExcel(filename, data) {
  const ws = xlsx.utils.aoa_to_sheet(data);
  const wb = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(wb, ws, 'Sheet1');
  xlsx.writeFile(wb, path.join(outputDir, filename));
}

function addDay(emp, dateStr, inTime = '09:00:00', outTime = '18:00:00') {
  return [
    [emp, dateStr, inTime, 'IN', 'DEV_MAIN'],
    [emp, dateStr, outTime, 'OUT', 'DEV_MAIN']
  ];
}

createExcel('TC01_Perfect_Attendance.xlsx', [ bioCols, ...addDay(emp1, '2026-08-01'), ...addDay(emp2, '2026-08-01') ]);
createExcel('TC02_Employee_Absent.xlsx', [ bioCols, ...addDay(emp3, '2026-08-02') ]);
createExcel('TC03_Half_Day.xlsx', [ bioCols, ...addDay(emp1, '2026-08-04', '09:00:00', '13:00:00') ]);
createExcel('TC04_Paid_Leave.xlsx', [ bioCols, ...addDay(emp3, '2026-08-05') ]);
createExcel('TC05_Unpaid_Leave.xlsx', [ bioCols, ...addDay(emp3, '2026-08-06') ]);
createExcel('TC06_Missing_OUT_Punch.xlsx', [ bioCols, [emp1, '2026-08-07', '09:00:00', 'IN', 'DEV_MAIN'] ]);
createExcel('TC07_Missing_IN_Punch.xlsx', [ bioCols, [emp1, '2026-08-08', '18:00:00', 'OUT', 'DEV_MAIN'] ]);
createExcel('TC08_Late_Arrival.xlsx', [ bioCols, ...addDay(emp1, '2026-08-09', '10:30:00', '18:00:00') ]);
createExcel('TC09_Early_Exit.xlsx', [ bioCols, ...addDay(emp1, '2026-08-10', '09:00:00', '16:00:00') ]);
createExcel('TC10_Overtime.xlsx', [ bioCols, ...addDay(emp1, '2026-08-11', '09:00:00', '21:00:00') ]);
createExcel('TC11_Weekend_Work.xlsx', [ bioCols, ...addDay(emp1, '2026-08-02', '09:00:00', '18:00:00') ]);
createExcel('TC12_Holiday_Work.xlsx', [ bioCols, ...addDay(emp1, '2026-08-15', '09:00:00', '18:00:00') ]);
createExcel('TC13_Duplicate_Records.xlsx', [ bioCols, [emp1, '2026-08-12', '09:00:00', 'IN', 'DEV_MAIN'], [emp1, '2026-08-12', '09:00:00', 'IN', 'DEV_MAIN'], [emp1, '2026-08-12', '18:00:00', 'OUT', 'DEV_MAIN'] ]);
createExcel('TC14_Invalid_Employee.xlsx', [ bioCols, ['INVALID_EMP_999', '2026-08-13', '09:00:00', 'IN', 'DEV_MAIN'] ]);
createExcel('TC15_Invalid_Date.xlsx', [ bioCols, [emp1, '2026-99-99', '09:00:00', 'IN', 'DEV_MAIN'] ]);
createExcel('TC16_Invalid_Time.xlsx', [ bioCols, [emp1, '2026-08-14', '25:99:00', 'IN', 'DEV_MAIN'] ]);
createExcel('TC17_Blank_Employee_Code.xlsx', [ bioCols, ['', '2026-08-15', '09:00:00', 'IN', 'DEV_MAIN'] ]);
createExcel('TC18_Blank_Date.xlsx', [ bioCols, [emp1, '', '09:00:00', 'IN', 'DEV_MAIN'] ]);
createExcel('TC19_Empty_Rows.xlsx', [ bioCols, [emp1, '2026-08-16', '09:00:00', 'IN', 'DEV_MAIN'], ['', '', '', '', ''], [emp1, '2026-08-16', '18:00:00', 'OUT', 'DEV_MAIN'] ]);
createExcel('TC20_Mixed_Scenarios.xlsx', [ bioCols, ...addDay(emp1, '2026-08-17'), ...addDay(emp2, '2026-08-17', '11:00:00', '18:00:00'), [emp3, '2026-08-17', '09:00:00', 'IN', 'DEV_MAIN'], ['INVALID', '2026-08-17', '09:00:00', 'IN', 'DEV_MAIN'] ]);
createExcel('TC21_New_Month.xlsx', [ bioCols, ...addDay(emp1, '2026-09-01') ]);
createExcel('TC22_Reupload_Same_File.xlsx', [ bioCols, ...addDay(emp1, '2026-08-01'), ...addDay(emp2, '2026-08-01') ]);

const largeData = [bioCols];
for(let i=1; i<=250; i++) { largeData.push([emp1, '2026-08-18', '09:00:00', 'IN', `DEV_${i}`]); largeData.push([emp1, '2026-08-18', '18:00:00', 'OUT', `DEV_${i}`]); }
createExcel('TC23_Large_Dataset.xlsx', largeData);
createExcel('TC24_Multiple_Departments.xlsx', [ bioCols, ...addDay(emp1, '2026-08-19'), ...addDay(emp2, '2026-08-19'), ...addDay(emp3, '2026-08-19') ]);

const endToEndData = [bioCols];
for(let day=1; day<=31; day++) {
  const d = String(day).padStart(2, '0');
  const dateStr = `2026-08-${d}`;
  if (![2, 9, 16, 23, 30].includes(day)) {
    endToEndData.push([emp1, dateStr, '09:00:00', 'IN', 'MAIN']); endToEndData.push([emp1, dateStr, '18:00:00', 'OUT', 'MAIN']);
    if (day !== 5 && day !== 6) {
      endToEndData.push([emp2, dateStr, '09:00:00', 'IN', 'MAIN']); endToEndData.push([emp2, dateStr, '18:00:00', 'OUT', 'MAIN']);
    }
  }
}
createExcel('TC25_End_To_End_Payroll.xlsx', endToEndData);
console.log('All 25 test files generated successfully in ./test_data/biometric_test_cases');
