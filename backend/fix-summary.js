const fs = require('fs');
const files = [
  'src/modules/tax/tax.summary.pdf.generator.js', 
  'src/modules/payroll/tds.summary.pdf.generator.js'
];
files.forEach(p => {
  if (fs.existsSync(p)) {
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
