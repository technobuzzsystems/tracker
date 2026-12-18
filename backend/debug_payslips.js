const payrollPayslipService = require('./src/modules/payroll/payroll.payslip.service');
const db = require('./src/config/database');

async function checkError() {
  try {
    const res = await payrollPayslipService.getAllPayslips({ payrollRunId: '82e0144a-4d10-4a45-b8cd-1010cd81bd59' });
    console.log('Success:', res.payslips.length);
  } catch (err) {
    console.error('Error in getAllPayslips:');
    console.error(err);
  } finally {
    process.exit();
  }
}
checkError();
