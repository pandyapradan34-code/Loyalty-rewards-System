// Read / write owner-editable settings stored in the `settings` table
const pool = require('../db');

const KEYS = ['conversion_points', 'conversion_paise', 'min_convert_paise', 'voucher_valid_days', 'default_product_points'];

async function getSettings(conn = pool) {
  const [rows] = await conn.query('SELECT name, value FROM settings');
  const s = {};
  for (const r of rows) s[r.name] = Number(r.value);
  return s;
}

async function updateSettings(values) {
  for (const key of KEYS) {
    if (values[key] !== undefined) {
      await pool.query(
        'INSERT INTO settings (name, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value)',
        [key, String(values[key])]
      );
    }
  }
  return getSettings();
}

module.exports = { getSettings, updateSettings, KEYS };
