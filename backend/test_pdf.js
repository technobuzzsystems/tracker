const db = require('./src/config/database');
const tds = require('./src/modules/payroll/tds.summary.pdf.generator');
const fs = require('fs');

async function run() {
    // get first employee
    const { rows } = await db.query('SELECT id FROM employees LIMIT 1');
    if(rows.length === 0) return console.log('no employee');
    
    const pdfBuffer = await tds.generate(rows[0].id, '2026');
    fs.writeFileSync('test.pdf', pdfBuffer);
    console.log('generated test.pdf');
    process.exit(0);
}
run();
