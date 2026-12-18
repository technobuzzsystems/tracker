const { pool } = require('./src/config/database');
const taxCtrl = require('./src/modules/tax/tax.controller');

(async () => {
    try {
        const db = require('./src/config/database');
        // Let's find an employee id
        const res = await db.query('SELECT id, user_id FROM employees LIMIT 1');
        const empId = res.rows[0].id;
        
        console.log('Testing employee', empId);
        
        const req = {
            query: { employeeId: empId, financialYear: '2026-2027' },
            user: { id: res.rows[0].user_id }
        };
        const r = {
            setHeader: (k,v) => console.log('setHeader', k, v),
            send: (b) => console.log('send length', b.length),
            status: (s) => ({ json: (o) => console.log('status json', s, o) })
        };
        
        await taxCtrl.downloadOfficialForm16(req, r, (err) => console.log('Next error:', err));
        await taxCtrl.downloadTaxSummary(req, r, (err) => console.log('Next error:', err));
        
    } catch(e) {
        console.error('Fatal:', e);
    }
    process.exit(0);
})();
