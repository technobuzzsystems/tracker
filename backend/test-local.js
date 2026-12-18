const http = require('http');

const data = JSON.stringify({
  email: 'technobuzzsystems@gmail.com',
  password: 'password'
});

const req = http.request({
  hostname: 'localhost',
  port: 3000,
  path: '/api/v1/auth/login',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': data.length
  }
}, res => {
  let body = '';
  res.on('data', d => body += d);
  res.on('end', () => {
    try {
      const parsed = JSON.parse(body);
      const token = parsed.data.token;
      
      const req2 = http.request({
        hostname: 'localhost',
        port: 3000,
        path: '/api/v1/tax/form16/summary?year=2026',
        method: 'GET',
        headers: { 'Authorization': 'Bearer ' + token }
      }, r2 => {
        let b2 = '';
        r2.on('data', d => b2 += d);
        r2.on('end', () => console.log('Summary:', r2.statusCode, b2.substring(0, 100)));
      });
      req2.end();
      
      const req3 = http.request({
        hostname: 'localhost',
        port: 3000,
        path: '/api/v1/tax/form16/official?year=2026',
        method: 'GET',
        headers: { 'Authorization': 'Bearer ' + token }
      }, r3 => {
        let b3 = '';
        r3.on('data', d => b3 += d);
        r3.on('end', () => console.log('Official:', r3.statusCode, b3.substring(0, 100)));
      });
      req3.end();

    } catch(e) { console.log('err', body); }
  });
});
req.write(data);
req.end();
