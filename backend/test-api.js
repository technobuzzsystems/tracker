const db = require('./src/config/database');
const http = require('http');

db.query('SELECT u.id, u.email, r.name as role FROM users u JOIN roles r ON u.role_id = r.id WHERE u.deleted_at IS NULL AND r.name IN (\'Admin\', \'Super Admin\') LIMIT 1').then(async res => {
    if (res.rows.length === 0) { console.log('No Admin found'); process.exit(0); }
    const jwt = require('jsonwebtoken');
    require('dotenv').config();
    const token = jwt.sign({ id: res.rows[0].id }, process.env.JWT_SECRET, { expiresIn: '1h' });
    
    const options = { hostname: 'localhost', port: process.env.PORT || 3000, path: '/api/v1/reimbursement/pending-claims', method: 'GET', headers: { 'Authorization': 'Bearer ' + token } };
    const req = http.request(options, (response) => {
        let data = ''; response.on('data', chunk => data += chunk);
        response.on('end', () => { console.log('Pending Claims Status:', response.statusCode, data); process.exit(0); });
    });
    req.on('error', e => { console.error('Req Error:', e.message); process.exit(1); });
    req.end();
}).catch(e => { console.error('DB Error:', e); process.exit(1); });
