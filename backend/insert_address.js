const db = require('./src/config/database');

async function insertAddress() {
  try {
    await db.query(`
      INSERT INTO company_settings (setting_key, setting_value) 
      VALUES ('company_address', '"Tech Park, Hinjewadi, Pune - 411057, Maharashtra, India"')
      ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value;
    `);
    console.log('Successfully added company_address to company_settings');
  } catch (err) {
    console.error('Error inserting address:', err);
  } finally {
    process.exit();
  }
}

insertAddress();
