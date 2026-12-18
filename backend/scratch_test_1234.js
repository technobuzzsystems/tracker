const { Client } = require('pg');

async function test1234() {
  const client = new Client({
    host: 'localhost',
    port: 5432,
    user: 'postgres',
    password: '1234',
    database: 'postgres'
  });
  try {
    await client.connect();
    console.log('>>> SUCCESS! PostgreSQL password "1234" WORKED!');
    await client.end();
    process.exit(0);
  } catch (err) {
    console.log('Failed:', err.message);
    process.exit(1);
  }
}

test1234();
