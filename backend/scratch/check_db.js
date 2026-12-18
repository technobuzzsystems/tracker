const { Client } = require('pg');
require('dotenv').config();

const client = new Client();
client.connect().then(() => {
  return client.query("SELECT column_name, is_nullable FROM information_schema.columns WHERE table_name = 'branches'");
}).then(res => {
  console.log("Branches columns:", res.rows);
  return client.query("SELECT column_name, is_nullable FROM information_schema.columns WHERE table_name = 'companies'");
}).then(res => {
  console.log("Companies columns:", res.rows);
}).finally(() => client.end());
