const { Client } = require('pg');
require('dotenv').config();
const client = new Client();
client.connect().then(() => client.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'users'")).then(res => console.log(res.rows)).finally(() => client.end());
