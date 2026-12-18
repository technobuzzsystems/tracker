const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');
(async () => {
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox', '--allow-file-access-from-files'] });
  const page = await browser.newPage();
  
  const rawPath = path.join(process.cwd(), '/uploads/logos/logo-1786014398884-841264918.png');
  const fileUrl = 'file:///' + rawPath.replace(/\\/g, '/');
  
  const html = `<html><body><img src='${fileUrl}' style='max-height:50px;' /></body></html>`;
  
  const tmpPath = path.join(process.cwd(), 'temp.html');
  fs.writeFileSync(tmpPath, html);
  
  await page.goto('file:///' + tmpPath.replace(/\\/g, '/'), { waitUntil: 'networkidle0' });
  await page.pdf({ path: 'test-logo8.pdf', format: 'A4' });
  
  await browser.close();
  console.log('Success, size:', fs.statSync('test-logo8.pdf').size);
})();
