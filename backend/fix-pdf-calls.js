const fs = require('fs');
const path = require('path');

const d = 'src/modules/';
const walk = (dir) => {
  fs.readdirSync(dir).forEach(f => {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (p.endsWith('.generator.js')) {
      let c = fs.readFileSync(p, 'utf8');
      const badString = ", displayHeaderFooter: true, footerTemplate: footerHtml, headerTemplate: '<div></div>'";
      if (c.includes(badString)) {
        const parts = c.split(badString);
        if (parts.length > 2) {
          c = parts[0] + badString + parts[parts.length - 1];
          fs.writeFileSync(p, c);
          console.log('Fixed', p);
        }
      }
    }
  });
};
walk(d);
