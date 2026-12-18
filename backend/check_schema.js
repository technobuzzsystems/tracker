const db = require('./src/config/database');
async function run() {
    try {
        const { rows } = await db.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'companies' OR table_name = 'company_settings'");
        console.log(rows);
    } catch(e) {
        console.error(e);
    }
    process.exit(0);
}
run();
