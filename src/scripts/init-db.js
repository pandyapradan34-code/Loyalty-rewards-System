// Creates the database (if missing) and all tables from db/schema.sql
// Usage: npm run db:init
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config({ quiet: true });

(async () => {
  const dbName = process.env.DB_NAME || 'loyalty_rewards';
  if (!/^[a-zA-Z0-9_]+$/.test(dbName)) throw new Error('DB_NAME may only contain letters, numbers and _');

  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true,
  });
  await conn.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\``);
  await conn.query(`USE \`${dbName}\``);
  const sql = fs.readFileSync(path.join(__dirname, '..', '..', 'db', 'schema.sql'), 'utf8');
  await conn.query(sql);
  await conn.end();
  console.log(`Database "${dbName}" is ready.`);
})().catch((err) => {
  console.error('DB init failed:', err.message);
  process.exit(1);
});
