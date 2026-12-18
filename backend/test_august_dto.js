const db = require('./src/config/database');
const payrollPayslipService = require('./src/modules/payroll/payroll.payslip.service');

async function testAugustDTO() {
  try {
    const payslipId = '85f3e1fe-38fd-4b9f-b989-eb82151d6fed';
    const res = await payrollPayslipService.getPayslipById(payslipId);
    console.log('=== UPDATED AUGUST PAYSLIP ATTENDANCE ===');
    console.log(res.attendance);
  } catch (err) {
    console.error(err);
  } finally {
    process.exit();
  }
}

testAugustDTO();
