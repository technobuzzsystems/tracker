const fs = require('fs');
const { generatePayslipPDF } = require('./src/modules/payroll/payslip.pdf.generator');
const payrollPayslipService = require('./src/modules/payroll/payroll.payslip.service');

const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  host: process.env.DB_HOST, port: process.env.DB_PORT,
  user: process.env.DB_USER, password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

async function run() {
  console.log('Loading payslip...');
  const psRow = await pool.query("SELECT id FROM payslips WHERE deleted_at IS NULL LIMIT 1");
  const payslipId = psRow.rows[0].id;
  
  const payslipData = await payrollPayslipService.getPayslipById(payslipId);
  console.log('Got payslip data. Generating PDF...');
  
  const writeStream = fs.createWriteStream('local-test.pdf');
  
  generatePayslipPDF(payslipData, writeStream);
  
  writeStream.on('finish', () => {
    console.log('PDF generated successfully!');
    process.exit(0);
  });
  
  writeStream.on('error', (err) => {
    console.error('Stream error:', err);
    process.exit(1);
  });
}

run().catch(console.error);
