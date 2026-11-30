// Customer side: redeem a QR code, profile, balance/history, convert points to discount vouchers
const express = require('express');
const rateLimit = require('express-rate-limit');
const pool = require('../../shared/db');
const { requireAuth, requireRole } = require('../../shared/middleware/auth');
const { extractCode, isValidCodeFormat, pointsToPaise, formatRupees, generateVoucherCode } = require('../../shared/lib/rewards');
const { getSettings } = require('../../shared/lib/settings');

const router = express.Router();
router.use(requireAuth, requireRole('customer'));

// Max 10 redeem attempts per minute per customer (stops brute-force guessing of codes)
const redeemLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: Number(process.env.REDEEM_RATE_LIMIT || 10),
  keyGenerator: (req) => 'user-' + req.user.id,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please wait a minute and try again.' },
});

async function logAttempt(userId, code, result, ip) {
  await pool.query('INSERT INTO scan_attempts (user_id, code, result, ip) VALUES (?, ?, ?, ?)',
    [userId, String(code).slice(0, 64), result, ip || null]);
}

// POST /api/customer/redeem  { code }
router.post('/redeem', redeemLimiter, async (req, res) => {
  const code = extractCode(req.body.code); // accepts a bare code or the full scanned URL
  const userId = req.user.id;

  if (!isValidCodeFormat(code)) {
    await logAttempt(userId, code, 'INVALID', req.ip);
    return res.status(400).json({ error: 'This is not a valid reward code' });
  }

  // IMPORTANT: we finish the transaction and RELEASE the connection before doing
  // any other database work (logging, reading the balance). Holding one pooled
  // connection while asking the pool for another deadlocks under heavy load.
  let outcome, redeemed;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Lock the row so two people scanning the same code at the same moment
    // cannot both get points. The second request waits, then sees REDEEMED.
    const [rows] = await conn.query(
      `SELECT q.id, q.status, q.points, p.name AS product_name
         FROM qr_codes q JOIN products p ON p.id = q.product_id
        WHERE q.code = ? FOR UPDATE`, [code]
    );
    const qr = rows[0];

    if (!qr) outcome = 'INVALID';
    else if (qr.status === 'REDEEMED') outcome = 'ALREADY_USED';
    else if (qr.status === 'VOID') outcome = 'VOID';
    else {
      await conn.query(
        "UPDATE qr_codes SET status = 'REDEEMED', redeemed_by = ?, redeemed_at = NOW() WHERE id = ? AND status = 'ACTIVE'",
        [userId, qr.id]
      );
      await conn.query('UPDATE users SET points = points + ? WHERE id = ?', [qr.points, userId]);
      await conn.query(
        "INSERT INTO point_transactions (user_id, type, points, qr_code_id) VALUES (?, 'EARN', ?, ?)",
        [userId, qr.points, qr.id]
      );
      outcome = 'SUCCESS';
    }

    if (outcome === 'SUCCESS') await conn.commit();
    else await conn.rollback();

    redeemed = qr;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  await logAttempt(userId, code, outcome, req.ip);
  if (outcome === 'INVALID') return res.status(404).json({ error: 'This code does not exist' });
  if (outcome === 'ALREADY_USED') return res.status(409).json({ error: 'This code has already been used' });
  if (outcome === 'VOID') return res.status(410).json({ error: 'This code has been cancelled by the company' });

  const [[u]] = await pool.query('SELECT points FROM users WHERE id = ?', [userId]);
  res.json({
    message: `You earned ${redeemed.points} points for ${redeemed.product_name}!`,
    pointsEarned: redeemed.points,
    balance: u.points,
  });
});

// GET /api/customer/summary - balance, its rupee value, settings, history, vouchers
router.get('/summary', async (req, res) => {
  const s = await getSettings();
  const [[u]] = await pool.query('SELECT points FROM users WHERE id = ?', [req.user.id]);
  const [history] = await pool.query(
    `SELECT t.type, t.points, t.created_at, p.name AS product_name, v.code AS voucher_code
       FROM point_transactions t
       LEFT JOIN qr_codes q ON q.id = t.qr_code_id
       LEFT JOIN products p ON p.id = q.product_id
       LEFT JOIN vouchers v ON v.id = t.voucher_id
      WHERE t.user_id = ? ORDER BY t.id DESC LIMIT 50`, [req.user.id]
  );
  const [vouchers] = await pool.query(
    `SELECT id, code, points, amount_paise, order_ref, note, created_at, used_at, expires_at,
            CASE WHEN status = 'ACTIVE' AND expires_at < NOW() THEN 'EXPIRED' ELSE status END AS status
       FROM vouchers WHERE user_id = ? ORDER BY id DESC LIMIT 50`, [req.user.id]
  );
  const [[earned]] = await pool.query(
    "SELECT COALESCE(SUM(points),0) AS p, COUNT(*) AS n FROM point_transactions WHERE user_id = ? AND type = 'EARN'", [req.user.id]);
  const valuePaise = pointsToPaise(u.points, s.conversion_points, s.conversion_paise);
  res.json({
    name: req.user.name,
    points: u.points,
    valuePaise,
    valueText: formatRupees(valuePaise),
    totalEarned: Number(earned.p),
    productsScanned: earned.n,
    rate: { points: s.conversion_points, paise: s.conversion_paise, text: `${s.conversion_points} points = ${formatRupees(s.conversion_paise)}` },
    minConvertPaise: s.min_convert_paise,
    minConvertText: formatRupees(s.min_convert_paise),
    minConvertPoints: Math.ceil((s.min_convert_paise * s.conversion_points) / s.conversion_paise),
    voucherValidDays: s.voucher_valid_days,
    history,
    vouchers,
  });
});

// GET/PUT /api/customer/profile
router.get('/profile', async (req, res) => {
  const { id, name, email, phone, points, created_at } = req.user;
  res.json({ id, name, email, phone, points, created_at });
});

router.put('/profile', async (req, res) => {
  const name = String(req.body.name || '').trim().slice(0, 100);
  const phone = String(req.body.phone || '').replace(/\s/g, '') || null;
  if (!name) return res.status(400).json({ error: 'Name is required' });
  if (phone && !/^\+?\d{10,13}$/.test(phone)) return res.status(400).json({ error: 'Enter a valid mobile number' });
  await pool.query('UPDATE users SET name = ?, phone = ? WHERE id = ?', [name, phone, req.user.id]);
  res.json({ message: 'Profile updated' });
});

// POST /api/customer/vouchers { points } - convert points into a discount voucher
router.post('/vouchers', async (req, res) => {
  const points = Number(req.body.points);
  if (!Number.isInteger(points) || points <= 0) return res.status(400).json({ error: 'Enter a whole number of points' });

  const s = await getSettings();
  const amountPaise = pointsToPaise(points, s.conversion_points, s.conversion_paise);
  if (amountPaise < s.min_convert_paise) {
    return res.status(400).json({ error: `Minimum voucher is ${formatRupees(s.min_convert_paise)}. ${points} points = ${formatRupees(amountPaise)}` });
  }

  let voucherCode;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    // Deduct only if the balance is enough - ONE statement, so double-clicking is safe
    const [upd] = await conn.query(
      'UPDATE users SET points = points - ? WHERE id = ? AND points >= ?', [points, req.user.id, points]
    );
    if (upd.affectedRows !== 1) {
      await conn.rollback();
      return res.status(400).json({ error: 'You do not have enough points' });
    }
    voucherCode = generateVoucherCode();
    const [v] = await conn.query(
      `INSERT INTO vouchers (code, user_id, points, amount_paise, rate_points, rate_paise, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, NOW() + INTERVAL ? DAY)`,
      [voucherCode, req.user.id, points, amountPaise, s.conversion_points, s.conversion_paise, s.voucher_valid_days]
    );
    await conn.query(
      "INSERT INTO point_transactions (user_id, type, points, voucher_id) VALUES (?, 'CONVERT', ?, ?)",
      [req.user.id, -points, v.insertId]
    );
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
  res.status(201).json({
    code: voucherCode,
    amountText: formatRupees(amountPaise),
    message: `Voucher ${voucherCode} worth ${formatRupees(amountPaise)} created. Show it at your next purchase.`,
  });
});

module.exports = router;
