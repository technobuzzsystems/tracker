const db = require('./src/config/database'); 
async function run() { 
  try { 
    // Just drop constraint and column if exists to reset, then add
    await db.query(`ALTER TABLE payslip_display_settings DROP CONSTRAINT IF EXISTS payslip_display_settings_pkey CASCADE;`);
    await db.query(`ALTER TABLE payslip_display_settings ADD COLUMN IF NOT EXISTS id UUID PRIMARY KEY DEFAULT gen_random_uuid();`);
    await db.query(`ALTER TABLE payslip_display_settings ALTER COLUMN company_id DROP NOT NULL;`);
    await db.query(`ALTER TABLE payslip_display_settings DROP CONSTRAINT IF EXISTS payslip_display_settings_company_id_key;`);
    await db.query(`ALTER TABLE payslip_display_settings ADD CONSTRAINT payslip_display_settings_company_id_key UNIQUE (company_id);`);
    console.log('DB altered successfully'); 
  } catch(e) { 
    console.error(e); 
  } finally { 
    process.exit(); 
  } 
} 
run();
