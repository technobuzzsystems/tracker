const fs = require('fs');
const path = require('path');
const db = require('../src/config/database');

async function runMigrations() {
    const migrationsDir = path.join(__dirname, '../src/database/migrations');
    const files = fs.readdirSync(migrationsDir).sort();

    const client = await db.pool.connect();
    
    try {
        console.log('Starting migrations...');
        for (const file of files) {
            // Only run the two new migrations
            if (file === '019_extend_attendance_status_enum.sql' || file === '020_create_biometric_tables.sql') {
                console.log(`Running migration: ${file}`);
                const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf-8');
                await client.query(sql);
                console.log(`Successfully completed: ${file}`);
            }
        }
        console.log('Migrations completed successfully.');
    } catch (error) {
        console.error('Migration failed:', error);
    } finally {
        client.release();
        process.exit(0);
    }
}

runMigrations();
