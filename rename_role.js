const { Client } = require('D:/siddhivinayak-groups/backend/node_modules/pg');
(async () => {
  const c = new Client({ host: 'localhost', port: 5432, user: 'postgres', password: '1234', database: 'siddhivinayak_db' });
  await c.connect();
  await c.query("UPDATE roles SET name = 'Supervisor' WHERE UPPER(name) = 'BRANCH ADMIN' OR UPPER(name) = 'BRANCH_ADMIN'");
  console.log('Renamed Branch Admin to Supervisor in roles table');
  await c.end();
})();
