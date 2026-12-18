const fs = require('fs');
const path = require('path');

const replacementCode = `  const _tmpPath = require('path').join(require('os').tmpdir(), 'pdf-' + Date.now() + '-' + Math.random().toString(36).substring(7) + '.html');
  require('fs').writeFileSync(_tmpPath, html);
  await page.goto('file:///' + _tmpPath.replace(/\\\\/g, '/'), { waitUntil: 'networkidle0' });`;

const d = 'src/modules/';
const walk = (dir) => {
  fs.readdirSync(dir).forEach(f => {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (p.endsWith('.generator.js')) {
      let c = fs.readFileSync(p, 'utf8');
      if (c.includes("await page.setContent(html, { waitUntil: 'networkidle0' });")) {
        c = c.replace("await page.setContent(html, { waitUntil: 'networkidle0' });", replacementCode);
        fs.writeFileSync(p, c);
        console.log('Fixed', p);
      }
    }
  });
};
walk(d);
