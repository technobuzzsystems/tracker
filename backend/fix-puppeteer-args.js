const fs = require('fs');
const path = require('path');

const d = 'src/modules/';
const walk = (dir) => {
  fs.readdirSync(dir).forEach(f => {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (p.endsWith('.generator.js')) {
      let c = fs.readFileSync(p, 'utf8');
      if (c.includes("args: ['--no-sandbox']")) {
        c = c.replace(/args: \['--no-sandbox'\]/g, "args: ['--no-sandbox', '--allow-file-access-from-files']");
        fs.writeFileSync(p, c);
        console.log('Fixed args in', p);
      }
    }
  });
};
walk(d);
