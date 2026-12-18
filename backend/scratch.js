const { Pool } = require('pg');
const pool = new Pool({ user: 'postgres', password: 'root', database: 'payroll_db' });

pool.query("SELECT setting_key, setting_value FROM company_settings WHERE setting_key IN ('company_name', 'company_address', 'company_pan') AND deleted_at IS NULL").then(companySettingsQuery => {
    const settingsMap = {};
    companySettingsQuery.rows.forEach(r => {
        try { 
            settingsMap[r.setting_key] = JSON.parse(r.setting_value); 
        }
        catch (e) { 
            settingsMap[r.setting_key] = r.setting_value; 
        }
    });
    console.log('settingsMap:', settingsMap);
    
    // Simulate company logic
    const company = { name: 'DB Name', address: null, pan_no: null };
    const pan = settingsMap['company_pan'] || company.pan_no || 'N/A';
    console.log('pan:', pan);
    
    process.exit(0);
});
