const fs = require('fs');
for (const p of [
  'D:/siddhivinayak-groups/backend/src/modules/branch/branch.routes.js',
  'D:/siddhivinayak-groups/backend/src/modules/department/department.routes.js',
  'D:/siddhivinayak-groups/backend/src/modules/designation/designation.routes.js',
]) {
  let s = fs.readFileSync(p, 'utf8');
  s = s.replace(/restrictTo\(([^)]+)\)/g, (m, inner) =>
    inner.includes('BRANCH_ADMIN') ? m : `restrictTo(${inner}, 'BRANCH_ADMIN')`
  );
  fs.writeFileSync(p, s);
  console.log('Updated', p);
}
