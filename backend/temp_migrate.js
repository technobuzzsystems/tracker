const fs = require('fs');
const path = require('path');
const db = require('./src/config/database');

async function ensureMigrationTable() {
  const sql = `
    CREATE TABLE IF NOT EXISTS migrations (
      name TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `;

  await db.query(sql);
}

async function getAppliedEntries(type) {
  const { rows } = await db.query('SELECT name FROM migrations WHERE type = $1', [type]);
  return new Set(rows.map((row) => row.name));
}

async function markApplied(name, type) {
  await db.query(
    'INSERT INTO migrations(name, type) VALUES ($1, $2) ON CONFLICT DO NOTHING',
    [name, type]
  );
}

async function runSqlFiles(directory, type, description) {
  if (!fs.existsSync(directory)) {
    return;
  }

  const files = fs.readdirSync(directory).sort();
  const appliedFiles = await getAppliedEntries(type);

  for (const file of files) {
    if (!file.endsWith('.sql')) {
      continue;
    }

    if (appliedFiles.has(file)) {
      console.log(`Skipping already applied ${description}: ${file}`);
      continue;
    }

    console.log(`Running ${description}: ${file}`);
    const sql = fs.readFileSync(path.join(directory, file), 'utf8');
    await db.query(sql);
    await markApplied(file, type);
  }
}

async function runMigrations() {
  try {
    await ensureMigrationTable();

    const migrationDir = path.join(__dirname, 'src', 'database', 'migrations');
    await runSqlFiles(migrationDir, 'migration', 'migration');

    const seedDir = path.join(__dirname, 'src', 'database', 'seeds');
    await runSqlFiles(seedDir, 'seed', 'seed');

    console.log('All migrations and seeds executed successfully');
    process.exit(0);
  } catch (err) {
    console.error('Error running migrations:', err);
    process.exit(1);
  }
}

runMigrations();
