const { Client } = require('pg');

const passwords = ['root', 'postgres', 'admin', '123456', 'Admin@123', 'password', 'Technopune@2025', 'SystemTech@2026'];

async function testPasswords() {
  for (const pass of passwords) {
    const client = new Client({
      host: 'localhost',
      port: 5432,
      user: 'postgres',
      password: pass,
      database: 'postgres'
    });
    try {
      await client.connect();
      console.log(`>>> SUCCESS! PostgreSQL password is: "${pass}"`);
      await client.end();
      process.exit(0);
    } catch (err) {
      console.log(`Failed for "${pass}": ${err.message}`);
    }
  }
  console.log('None of the common passwords worked.');
  process.exit(1);
}

testPasswords();
