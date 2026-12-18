const http = require('http');

const data = JSON.stringify({ status: 'approved' });

const options = {
  hostname: 'localhost',
  port: 3000,
  path: '/api/v1/tax/declarations/6d879b7d-943e-4662-9e18-b67a7c377416/status',
  method: 'PATCH',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': data.length
  }
};

const req = http.request(options, res => {
  let body = '';
  res.on('data', d => body += d);
  res.on('end', () => {
    console.log('STATUS:', res.statusCode);
    console.log('BODY:', body);
    process.exit(0);
  });
});

req.on('error', error => {
  console.error(error);
  process.exit(1);
});

req.write(data);
req.end();
