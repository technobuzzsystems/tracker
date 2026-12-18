const fs = require('fs');
const path = require('path');

const filesToFix = [
  'attendance/attendance.service.js',
  'department/department.service.js',
  'designation/designation.service.js',
  'employee/employee.service.js'
];

for (const f of filesToFix) {
  const p = path.join('d:/Payroll-back/Payroll_backend/src/modules', f);
  if (fs.existsSync(p)) {
    let content = fs.readFileSync(p, 'utf8');
    
    // Fix attendance.service.js paramCount used before initialization
    if (f.includes('attendance.service.js')) {
      content = content.replace(
        "const values = [];\n  let paramCount = 1;", 
        ""
      );
      content = content.replace(
        "const conditions = ['a.deleted_at IS NULL'];", 
        "const conditions = ['a.deleted_at IS NULL'];\n  const values = [];\n  let paramCount = 1;"
      );
    }
    
    // Fix missing $ sign for paramCount in conditions
    content = content.replace(/e\.company_id = \$\{paramCount\}/g, "e.company_id = $${paramCount}");
    content = content.replace(/e\.branch_id = \$\{paramCount\}/g, "e.branch_id = $${paramCount}");
    content = content.replace(/company_id = \$\{paramCount\}/g, "company_id = $${paramCount}"); // for non-aliased queries
    content = content.replace(/branch_id = \$\{paramCount\}/g, "branch_id = $${paramCount}"); // for non-aliased queries
    
    fs.writeFileSync(p, content, 'utf8');
    console.log('Fixed', p);
  }
}
