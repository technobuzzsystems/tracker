const db = require('./src/config/database');
const fs = require('fs');
const path = require('path');

async function runChatMigration() {
  try {
    console.log('Running chat migration script on PostgreSQL...');
    const sqlPath = path.join(__dirname, 'src', 'database', 'migrations', '039_create_chat_tables.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');

    await db.query(sql);
    console.log('SUCCESS: Chat tables created on local database!');
    process.exit(0);
  } catch (err) {
    console.error('Migration Error:', err);
    process.exit(1);
  }
}

runChatMigration();
