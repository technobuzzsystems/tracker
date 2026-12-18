require('dotenv').config();
const db = require('../src/config/database');

async function test() {
  const whereClause = 'WHERE deleted_at IS NULL';
  const countQuery = `SELECT COUNT(*) as total FROM branches ${whereClause}`;
  const values = [];
  console.log('countQuery:', countQuery, values);
  const countResult = await db.query(countQuery, values);
  console.log('countResult:', countResult.rows);

  const dataQuery = `
    SELECT * FROM branches 
    ${whereClause} 
    ORDER BY created_at DESC 
    LIMIT $1 OFFSET $2
  `;
  const dataResult = await db.query(dataQuery, [10, 0]);
  console.log('dataResult:', dataResult.rows.length);
}
test();
