// Fills the database with DEMO data so the owner portal has something to show:
// products, QR batches, customers, redeemed codes, vouchers and some failed scans.
// Usage: npm run seed:demo      (safe to run again - it skips data that already exists)
const bcrypt = require('bcryptjs');
const pool = require('../db');
const { generateCode, generateVoucherCode, pointsToPaise } = require('../lib/rewards');
const { getSettings } = require('../lib/settings');

const PRODUCTS = [
  { name: 'Teddy Bear – Large', sku: 'TB-L-01', points: 100 },
  { name: 'Building Blocks Set (200 pcs)', sku: 'BB-200', points: 150 },
  { name: 'Remote Control Car', sku: 'RC-CAR-07', points: 250 },
  { name: 'Puzzle Board – Animals', sku: 'PZ-ANM-12', points: 50 },
  { name: 'Kids Art & Craft Kit', sku: 'ART-KIT-05', points: 120 },
];

const CUSTOMERS = [
  { name: 'Ravi Patel', email: 'ravi.patel@example.com', phone: '9876543210', scans: 12 },
  { name: 'Priya Shah', email: 'priya.shah@example.com', phone: '9825012345', scans: 9 },
  { name: 'Amit Desai', email: 'amit.desai@example.com', phone: '9909098765', scans: 6 },
  { name: 'Neha Joshi', email: 'neha.joshi@example.com', phone: '9737011122', scans: 4 },
  { name: 'Karan Mehta', email: 'karan.mehta@example.com', phone: '9898123456', scans: 2 },
  { name: 'Sneha Trivedi', email: 'sneha.trivedi@example.com', phone: null, scans: 0 },
];
const DEMO_PASSWORD = 'demo1234'; // all demo customers can log in with this

(async () => {
  const [[admin]] = await pool.query("SELECT id FROM users WHERE role='admin' LIMIT 1");
  if (!admin) throw new Error('Run "npm run seed:admin" first');
  const [[already]] = await pool.query("SELECT COUNT(*) AS n FROM users WHERE email = 'ravi.patel@example.com'");
  if (already.n) { console.log('Demo data already exists - nothing to do.'); return; }

  const s = await getSettings();

  // 1. Products + one batch of 40 codes each
  const productIds = [];
  for (const p of PRODUCTS) {
    await pool.query('INSERT IGNORE INTO products (name, sku, points) VALUES (?, ?, ?)', [p.name, p.sku, p.points]);
    const [[row]] = await pool.query('SELECT id, points FROM products WHERE sku = ?', [p.sku]);
    const [b] = await pool.query(
      'INSERT INTO qr_batches (product_id, quantity, points_each, note, created_by) VALUES (?, 40, ?, ?, ?)',
      [row.id, row.points, 'Demo batch', admin.id]);
    const codes = [...Array(40)].map(() => [generateCode(), b.insertId, row.id, row.points]);
    await pool.query('INSERT INTO qr_codes (code, batch_id, product_id, points) VALUES ?', [codes]);
    productIds.push(row.id);
  }

  // 2. Customers who scanned some boxes (spread over the last 10 days)
  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
  for (const c of CUSTOMERS) {
    const [u] = await pool.query(
      "INSERT INTO users (name, email, phone, password_hash, role, created_at) VALUES (?, ?, ?, ?, 'customer', NOW() - INTERVAL 12 DAY)",
      [c.name, c.email, c.phone, hash]);
    const userId = u.insertId;
    let balance = 0;
    for (let i = 0; i < c.scans; i++) {
      const productId = productIds[i % productIds.length];
      const [[qr]] = await pool.query(
        "SELECT id, code, points FROM qr_codes WHERE product_id = ? AND status = 'ACTIVE' LIMIT 1", [productId]);
      const daysAgo = Math.floor(Math.random() * 10);
      await pool.query(
        `UPDATE qr_codes SET status='REDEEMED', redeemed_by=?, redeemed_at=NOW() - INTERVAL ? DAY - INTERVAL ? MINUTE WHERE id=?`,
        [userId, daysAgo, Math.floor(Math.random() * 600), qr.id]);
      await pool.query(
        "INSERT INTO point_transactions (user_id, type, points, qr_code_id, created_at) VALUES (?, 'EARN', ?, ?, NOW() - INTERVAL ? DAY)",
        [userId, qr.points, qr.id, daysAgo]);
      await pool.query("INSERT INTO scan_attempts (user_id, code, result, ip) VALUES (?, ?, 'SUCCESS', '127.0.0.1')", [userId, qr.code]);
      balance += qr.points;
    }

    // 3. Top two customers converted points into vouchers (one used at billing, one still active)
    if (c.scans >= 9) {
      for (const used of [c.email.startsWith('ravi')]) { // Ravi's voucher was used, Priya's is still active
        const pts = 1000;
        if (balance < pts) break;
        const [v] = await pool.query(
          `INSERT INTO vouchers (code, user_id, points, amount_paise, rate_points, rate_paise, expires_at, status, used_at, order_ref, processed_by)
           VALUES (?, ?, ?, ?, ?, ?, NOW() + INTERVAL ? DAY, ?, ?, ?, ?)`,
          [generateVoucherCode(), userId, pts, pointsToPaise(pts, s.conversion_points, s.conversion_paise),
            s.conversion_points, s.conversion_paise, s.voucher_valid_days,
            used ? 'USED' : 'ACTIVE', used ? new Date() : null, used ? 'INV-' + (1040 + userId) : null, used ? admin.id : null]);
        await pool.query("INSERT INTO point_transactions (user_id, type, points, voucher_id) VALUES (?, 'CONVERT', ?, ?)",
          [userId, -pts, v.insertId]);
        balance -= pts;
      }
    }
    await pool.query('UPDATE users SET points = ? WHERE id = ?', [balance, userId]);

    // 4. One customer looks suspicious: many wrong codes today
    if (c.email === 'karan.mehta@example.com') {
      for (let i = 0; i < 7; i++) {
        await pool.query("INSERT INTO scan_attempts (user_id, code, result, ip) VALUES (?, ?, 'INVALID', '103.21.44.9')", [userId, generateCode()]);
      }
      await pool.query("INSERT INTO scan_attempts (user_id, code, result, ip) VALUES (?, ?, 'ALREADY_USED', '103.21.44.9')", [userId, generateCode()]);
    }
  }

  console.log(`Demo data added: ${PRODUCTS.length} products, ${PRODUCTS.length * 40} QR codes, ${CUSTOMERS.length} customers.`);
  console.log(`Demo customers can log in with password: ${DEMO_PASSWORD}  (e.g. ravi.patel@example.com)`);
})()
  .catch((err) => { console.error('Demo seed failed:', err.message); process.exitCode = 1; })
  .finally(() => pool.end());
