const db = require('./src/config/database');

async function seed() {
    const logs = [
        { first_name: 'Super', last_name: 'Admin', role: 'Super Admin', module: 'Payroll', action: 'Payroll Processed', details: 'Payslip generated for 25 employees', status: 'Success', ip: '192.168.1.10' },
        { first_name: 'Priya', last_name: 'More', role: 'Employee', module: 'Employee', action: 'Profile Updated', details: 'Updated contact information', status: 'Success', ip: '192.168.1.25' },
        { first_name: 'Rahul', last_name: 'Mehta', role: 'HR Admin', module: 'Leave', action: 'Leave Approved', details: 'Approved leave for Vaishnavi', status: 'Success', ip: '192.168.1.18' },
        { first_name: 'Super', last_name: 'Admin', role: 'Super Admin', module: 'Settings', action: 'Role Updated', details: 'Updated role permissions', status: 'Failed', ip: '192.168.1.10' },
        { first_name: 'Siya', last_name: 'Sharma', role: 'Employee', module: 'Login', action: 'Failed Login Attempt', details: 'Invalid password attempt', status: 'Failed', ip: '192.168.1.33' }
    ];

    try {
        console.log('Inserting mock data...');
        const userRes = await db.query('SELECT id FROM users LIMIT 1');
        const userId = userRes.rows.length > 0 ? userRes.rows[0].id : null;

        for (const log of logs) {
            const query = `
                INSERT INTO audit_logs (user_id, role, module, action, new_value, status, ip_address)
                VALUES ($1, $2, $3, $4, $5, $6, $7)
            `;
            const newValue = JSON.stringify({ manual_details: log.details, mock_fn: log.first_name, mock_ln: log.last_name });
            await db.query(query, [userId, log.role, log.module, log.action, newValue, log.status, log.ip]);
        }
        console.log('Inserted 5 mock audit logs successfully!');
        process.exit(0);
    } catch (e) {
        console.error(e);
        process.exit(1);
    }
}

seed();
