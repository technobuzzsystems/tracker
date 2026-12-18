const db = require('./src/config/database');
const settingsService = require('./src/modules/settings/settings.service');

async function test() {
    const { rows: empRows } = await db.query(
        `SELECT e.first_name, e.last_name, e.employee_code, e.pan_number, 
                c.name as company_name, c.pan_no as company_pan, c.tan_no as company_tan, c.address as company_address,
                d.name as department_name
         FROM employees e
         JOIN companies c ON e.company_id = c.id
         LEFT JOIN departments d ON e.department_id = d.id
         WHERE e.id = (SELECT id FROM employees LIMIT 1)`
    );
    const emp = empRows[0] || {};
    const company = await settingsService.getCompanySettings();

    console.log("emp.company_pan:", emp.company_pan);
    console.log("company.company_pan:", company.company_pan);
    console.log("company.pan_no:", company.pan_no);
    console.log(company.company_pan || emp.company_pan || 'N/A');
    process.exit(0);
}
test();
