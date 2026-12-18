const puppeteer = require('puppeteer');
const path = require('path');
(async () => {
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox', '--allow-file-access-from-files'] });
  const page = await browser.newPage();
  const rawPath = path.join(process.cwd(), '/uploads/logos/logo-1786014398884-841264918.png').replace(/\\/g, '/');
  const fileUrl = 'file:///' + rawPath;
  const html = `<html><body><img src='${fileUrl}' style='max-height:50px;' /></body></html>`;
  await page.setContent(html, { waitUntil: 'networkidle0' });
  await page.pdf({ path: 'test-logo.pdf', format: 'A4' });
  await browser.close();
  console.log('Success, url:', fileUrl);
})();
