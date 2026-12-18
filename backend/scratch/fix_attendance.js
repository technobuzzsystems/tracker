const fs = require('fs');
const p = 'd:/Payroll-back/Payroll_backend/src/modules/attendance/attendance.service.js';
let content = fs.readFileSync(p, 'utf8');

// 1. Move `const values = [];\n  let paramCount = 1;` from line ~29 to line 9
content = content.replace("  const values = [];\n  let paramCount = 1;\n", "");
content = content.replace(
  "  const conditions = ['a.deleted_at IS NULL'];\n", 
  "  const conditions = ['a.deleted_at IS NULL'];\n  const values = [];\n  let paramCount = 1;\n"
);

// 2. Fix the missing $ sign in the four places in attendance.service.js
content = content.replace(/e\.company_id = \$\{paramCount\}/g, "e.company_id = $${paramCount}");
content = content.replace(/e\.branch_id = \$\{paramCount\}/g, "e.branch_id = $${paramCount}");

fs.writeFileSync(p, content, 'utf8');
console.log('Fixed attendance.service.js');
