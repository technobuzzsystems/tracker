const service = require('./src/modules/attendance/attendance_monthly_summary.service');

async function test() {
  console.log("=== SEPTEMBER 2026 ===");
  const res = await service.getMonthlySummary({ month: 9, year: 2026, limit: 10 });
  res.summary.forEach(s => {
    console.log(`${s.employee_code} (${s.first_name} ${s.last_name}):`);
    console.log(`  Working Days: ${s.working_days}`);
    console.log(`  Present: ${s.present_days}`);
    console.log(`  Absent: ${s.absent_days}`);
    console.log(`  Half Days: ${s.half_days}`);
    console.log(`  Paid Leave: ${s.paid_leave_days}`);
    console.log(`  Unpaid Leave: ${s.unpaid_leave_days}`);
    console.log(`  LOP Days: ${s.lop_days}`);
    console.log(`  Payable Days: ${s.payable_days}`);
  });
  
  process.exit(0);
}

test().catch(err => {
  console.error(err);
  process.exit(1);
});
