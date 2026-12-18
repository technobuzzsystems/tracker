const fs = require('fs');
const lines = fs.readFileSync('src/modules/tax/tax.controller.js', 'utf8').split('\n');
lines.forEach((line, index) => {
    if (line.includes('export24QData') || line.includes('exportMonthlyTDSData')) {
        console.log(`${index + 1}: ${line}`);
    }
});
