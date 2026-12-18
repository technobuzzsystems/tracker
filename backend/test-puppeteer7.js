const puppeteer = require('puppeteer');
const path = require('path');
(async () => {
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  
  const logoUrl = '/uploads/logos/logo-1786014398884-841264918.png';
  const url = `http://127.0.0.1:3000${logoUrl}`;
  const html = `<html><body><img src='${url}' style='max-height:50px;' /></body></html>`;
  
  await page.setContent(html, { waitUntil: 'networkidle0' });
  await page.pdf({ path: 'test-logo7.pdf', format: 'A4' });
  
  await browser.close();
  const fs = require('fs');
  console.log('Success, size:', fs.statSync('test-logo7.pdf').size);
})();
