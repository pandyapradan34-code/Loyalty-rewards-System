// Creates (or resets the password of) the factory owner's admin account
// Usage: npm run seed:admin   (reads ADMIN_NAME / ADMIN_EMAIL / ADMIN_PASSWORD from .env)
const bcrypt = require('bcryptjs');
const pool = require('../db');

(async () => {
  const name = process.env.ADMIN_NAME || 'Factory Owner';
  const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  if (!email || password.length < 8) {
    throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (min 8 chars) in .env first');
  }
  const hash = await bcrypt.hash(password, 10);
  await pool.query(
    `INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'admin')
     ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), role = 'admin', name = VALUES(name)`,
    [name, email, hash]
  );
  console.log(`Admin account ready: ${email}`);
  await pool.end();
})().catch(async (err) => {
  console.error('Seeding admin failed:', err.message);
  await pool.end();
  process.exit(1);
});
