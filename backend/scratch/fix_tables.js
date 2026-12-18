const db = require('../src/config/database');

async function fixTables() {
  try {
    console.log('Adding columns to companies...');
    await db.query(`ALTER TABLE companies ADD COLUMN IF NOT EXISTS gst_no VARCHAR(50);`);
    await db.query(`ALTER TABLE companies ADD COLUMN IF NOT EXISTS pan_no VARCHAR(50);`);
    await db.query(`ALTER TABLE companies ADD COLUMN IF NOT EXISTS pf_no VARCHAR(50);`);
    await db.query(`ALTER TABLE companies ADD COLUMN IF NOT EXISTS esi_no VARCHAR(50);`);
    await db.query(`ALTER TABLE companies ADD COLUMN IF NOT EXISTS address TEXT;`);
    await db.query(`ALTER TABLE companies ADD COLUMN IF NOT EXISTS email VARCHAR(255);`);
    await db.query(`ALTER TABLE companies ADD COLUMN IF NOT EXISTS phone VARCHAR(20);`);

    console.log('Adding columns to branches...');
    await db.query(`ALTER TABLE branches ADD COLUMN IF NOT EXISTS address TEXT;`);
    await db.query(`ALTER TABLE branches ADD COLUMN IF NOT EXISTS city VARCHAR(100);`);
    await db.query(`ALTER TABLE branches ADD COLUMN IF NOT EXISTS state VARCHAR(100);`);
    await db.query(`ALTER TABLE branches ADD COLUMN IF NOT EXISTS country VARCHAR(100);`);
    await db.query(`ALTER TABLE branches ADD COLUMN IF NOT EXISTS pincode VARCHAR(20);`);
    await db.query(`ALTER TABLE branches ADD COLUMN IF NOT EXISTS phone VARCHAR(20);`);
    await db.query(`ALTER TABLE branches ADD COLUMN IF NOT EXISTS email VARCHAR(255);`);
    
    console.log('Done!');
  } catch(e) {
    console.error(e);
  }
}
fixTables();
