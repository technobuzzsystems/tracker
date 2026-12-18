const fs = require('fs');
const path = require('path');

const files = [
  'src/modules/designation/designation.service.js',
  'src/modules/employee/employee.service.js',
  'src/modules/department/department.service.js',
  'src/modules/attendance/attendance.service.js',
  'src/modules/payroll/payroll.service.js'
];

files.forEach(f => {
  const p = path.resolve(__dirname, f);
  if (fs.existsSync(p)) {
    let content = fs.readFileSync(p, 'utf8');
    
    // Convert `'SELECT ... ${...}'` to ``` `SELECT ... ${...}` ```
    
    // 1. departments query
    const old1 = "'SELECT id FROM departments WHERE id = $1 AND deleted_at IS NULL ${userCtx && userCtx.roleName !== 'Super Admin' ? `AND company_id = '${userCtx.companyId}'` : ''}'";
    const new1 = "`SELECT id FROM departments WHERE id = $1 AND deleted_at IS NULL ${userCtx && userCtx.roleName !== 'Super Admin' ? \\`AND company_id = '${userCtx.companyId}'\\` : ''}`";
    content = content.split(old1).join(new1);

    // 2. designations query
    const old2 = "'SELECT id FROM designations WHERE id = $2 AND deleted_at IS NULL ${userCtx && userCtx.roleName !== 'Super Admin' ? `AND company_id = '${userCtx.companyId}'` : ''}'";
    const new2 = "`SELECT id FROM designations WHERE id = $2 AND deleted_at IS NULL ${userCtx && userCtx.roleName !== 'Super Admin' ? \\`AND company_id = '${userCtx.companyId}'\\` : ''}`";
    content = content.split(old2).join(new2);

    fs.writeFileSync(p, content, 'utf8');
  }
});
console.log('Fixed quotes via simple string replace');
