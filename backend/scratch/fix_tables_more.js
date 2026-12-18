const db = require('../src/config/database');

async function fixTablesMore() {
  try {
    console.log('Adding more columns to companies...');
    await db.query(`ALTER TABLE companies ADD COLUMN IF NOT EXISTS created_by UUID;`);
    await db.query(`ALTER TABLE companies ADD COLUMN IF NOT EXISTS updated_by UUID;`);
    await db.query(`ALTER TABLE companies ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;`);
    await db.query(`ALTER TABLE companies ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;`);
    await db.query(`ALTER TABLE companies ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP WITH TIME ZONE;`);

    console.log('Adding more columns to branches...');
    await db.query(`ALTER TABLE branches ADD COLUMN IF NOT EXISTS manager UUID;`);
    await db.query(`ALTER TABLE branches ADD COLUMN IF NOT EXISTS created_by UUID;`);
    await db.query(`ALTER TABLE branches ADD COLUMN IF NOT EXISTS updated_by UUID;`);
    await db.query(`ALTER TABLE branches ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;`);
    await db.query(`ALTER TABLE branches ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;`);
    await db.query(`ALTER TABLE branches ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP WITH TIME ZONE;`);
    
    console.log('Done!');
  } catch(e) {
    console.error(e);
  }
}
fixTablesMore();
