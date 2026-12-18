const fs = require('fs');
const path = require('path');

function walk(dir) {
  fs.readdirSync(dir).forEach(f => {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) {
      walk(p);
    } else if (p.endsWith('.js')) {
      const content = fs.readFileSync(p, 'utf8');
      if (content.includes("'Super Admin'")) {
        const newContent = content.replace(/'Super Admin'/g, "'SUPER_ADMIN'");
        fs.writeFileSync(p, newContent, 'utf8');
        console.log('Fixed', p);
      }
    }
  });
}
walk('src/modules');
