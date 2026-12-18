const db = require('../../config/database');

exports.getCompanySettings = async () => {
  const { rows } = await db.query(
    "SELECT setting_key, setting_value FROM company_settings WHERE deleted_at IS NULL"
  );
  
  const settings = {};
  rows.forEach((r) => {
    settings[r.setting_key] = r.setting_value;
  });
  
  return settings;
};

exports.updateCompanySettings = async (settingsToUpdate) => {
  const keys = Object.keys(settingsToUpdate);
  if (keys.length === 0) return;

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    
    for (const key of keys) {
      const value = JSON.stringify(settingsToUpdate[key]);
      
      await client.query(
        `INSERT INTO company_settings (id, setting_key, setting_value) 
         VALUES (gen_random_uuid(), $1, $2)
         ON CONFLICT (setting_key) 
         DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_at = NOW()`,
        [key, value]
      );
    }
    
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};
