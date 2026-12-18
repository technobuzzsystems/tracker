const { spawn } = require('child_process');
console.log('Starting server for curl test...');
const s = spawn('node', ['src/server.js']);
setTimeout(() => {
  console.log('Running curl...');
  const c = spawn('curl', ['-v', 'http://localhost:3000/api/v1/payroll/payslips/be019a3c-69f5-49a9-9da4-d3e43eb55f76/pdf', '-H', 'Authorization: Bearer <fetch-token>'], { stdio: 'inherit' });
  c.on('close', () => {
    s.kill();
  });
}, 3000);
