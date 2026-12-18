const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');
(async () => {
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  
  const rawPath = path.join(process.cwd(), '/uploads/logos/logo-1786014398884-841264918.png');
  const b64 = fs.readFileSync(rawPath, 'base64');
  const src = 'data:image/png;base64,' + b64;
  
  const html = `<html><body><img src='${src}' style='max-height:50px;' /></body></html>`;
  
  const tmpPath = path.join(process.cwd(), 'temp.html');
  fs.writeFileSync(tmpPath, html);
  
  await page.goto('file:///' + tmpPath.replace(/\\/g, '/'), { waitUntil: 'networkidle0' });
  await page.pdf({ path: 'test-logo6.pdf', format: 'A4' });
  
  await browser.close();
  console.log('Success, size:', fs.statSync('test-logo6.pdf').size);
})();
