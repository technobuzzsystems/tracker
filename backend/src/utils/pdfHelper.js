const fs = require('fs');
const path = require('path');

exports.getBase64Logo = (logoUrl) => {
  if (!logoUrl) return '';
  const fullPath = path.join(process.cwd(), logoUrl).replace(/\\/g, '/');
  return `file:///${fullPath.startsWith('/') ? fullPath.slice(1) : fullPath}`;
};

exports.wrapHtml = (companyName, contentHtml, title, subtitle = '', logoUrl = '') => {
  const logoBase64 = exports.getBase64Logo(logoUrl);
  const logoHtml = logoBase64 ? `<img src="${logoBase64}" style="max-height: 50px; display: block; margin: 0 auto 10px auto;" />` : '';
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<style>
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { height: 100%; margin: 0; }
  body { font-family: 'Inter', sans-serif; padding: 16px; color: #1e293b; background: #fff; font-size: 13px; display: flex; flex-direction: column; min-height: 100vh; }
  .footer-box { margin-top: auto !important; text-align: center !important; }

  .header { text-align: center; border-bottom: 2px solid #e2e8f0; padding-bottom: 12px; margin-bottom: 16px; }
  .header h1 { font-size: 22px; color: #0f172a; margin-bottom: 4px; }
  .header h2 { font-size: 14px; color: #0369a1; font-weight: 700; letter-spacing: 0.5px; margin-bottom: 4px; }
  .header p  { font-size: 12px; color: #64748b; }
</style>
</head>
<body>
<div class="header">
  ${logoHtml}
  <h1>${companyName || 'Company Name'}</h1>
  <h2>${title}</h2>
  ${subtitle ? `<p>${subtitle}</p>` : ''}
</div>
${contentHtml}
</body>
</html>`;
};
