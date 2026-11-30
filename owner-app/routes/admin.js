// Owner (admin) side: products, QR batches, settings, discount vouchers, monitoring
const express = require('express');
const QRCode = require('qrcode');
const PDFDocument = require('pdfkit');
const pool = require('../../shared/db');
const { requireAuth, requireRole } = require('../../shared/middleware/auth');
const { generateCode, formatRupees } = require('../../shared/lib/rewards');
const { getSettings, updateSettings } = require('../../shared/lib/settings');

const router = express.Router();
router.use(requireAuth, requireRole('admin'));

const MAX_BATCH = 5000;
// QR codes point to the CUSTOMER app (a different server/port)
const appUrl = () => (process.env.CUSTOMER_APP_URL || 'http://localhost:3000').replace(/\/$/, '');
const redeemUrl = (code) => `${appUrl()}/redeem?code=${code}`;

function positiveInt(v) {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

// ---------- Dashboard ----------
router.get('/stats', async (req, res) => {
  const [[codes]] = await pool.query(`SELECT
      COUNT(*) AS total,
      SUM(status='ACTIVE') AS active,
      SUM(status='REDEEMED') AS redeemed,
      SUM(status='VOID') AS voided
    FROM qr_codes`);
  const [[cust]] = await pool.query(
    "SELECT COUNT(*) AS customers, COALESCE(SUM(points),0) AS outstanding_points FROM users WHERE role='customer'");
  const [[issued]] = await pool.query("SELECT COALESCE(SUM(points),0) AS p FROM point_transactions WHERE type='EARN'");
  const [[vc]] = await pool.query(`SELECT
      COALESCE(SUM(CASE WHEN status='ACTIVE' AND expires_at >= NOW() THEN amount_paise END),0) AS open_paise,
      COALESCE(SUM(CASE WHEN status='USED' THEN amount_paise END),0) AS used_paise,
      SUM(status='ACTIVE' AND expires_at >= NOW()) AS open_count,
      SUM(status='USED') AS used_count
    FROM vouchers`);
  const [[fails]] = await pool.query(
    "SELECT COUNT(*) AS n FROM scan_attempts WHERE result <> 'SUCCESS' AND created_at > NOW() - INTERVAL 1 DAY");
  const [daily] = await pool.query(`SELECT DATE_FORMAT(redeemed_at, '%Y-%m-%d') AS day, COUNT(*) AS scans
      FROM qr_codes WHERE status='REDEEMED' AND redeemed_at > NOW() - INTERVAL 14 DAY
      GROUP BY day ORDER BY day`);
  const [byProduct] = await pool.query(`SELECT p.name, COUNT(q.id) AS total, SUM(q.status='REDEEMED') AS redeemed
      FROM products p LEFT JOIN qr_codes q ON q.product_id = p.id GROUP BY p.id ORDER BY p.name`);
  const s = await getSettings();

  res.json({
    codes: { total: codes.total, active: Number(codes.active || 0), redeemed: Number(codes.redeemed || 0), voided: Number(codes.voided || 0) },
    customers: cust.customers,
    pointsIssued: Number(issued.p),
    outstandingPoints: Number(cust.outstanding_points),
    openVouchers: Number(vc.open_count || 0),
    openVouchersText: formatRupees(Number(vc.open_paise)),
    usedVouchers: Number(vc.used_count || 0),
    discountGivenText: formatRupees(Number(vc.used_paise)),
    failedScans24h: fails.n,
    daily,
    byProduct,
    settings: s,
  });
});

// ---------- Settings (points -> money rate) ----------
router.get('/settings', async (req, res) => res.json(await getSettings()));

router.put('/settings', async (req, res) => {
  // The form sends rupees; we store paise.
  const points = positiveInt(req.body.conversionPoints);
  const rupees = Number(req.body.conversionRupees);
  const minRupees = Number(req.body.minConvertRupees);
  const defPoints = positiveInt(req.body.defaultProductPoints);
  const validDays = positiveInt(req.body.voucherValidDays);
  if (!points || !(rupees > 0) || !(minRupees >= 0) || !defPoints || !validDays) {
    return res.status(400).json({ error: 'All values must be positive numbers' });
  }
  const s = await updateSettings({
    conversion_points: points,
    conversion_paise: Math.round(rupees * 100),
    min_convert_paise: Math.round(minRupees * 100),
    default_product_points: defPoints,
    voucher_valid_days: validDays,
  });
  res.json({ message: 'Settings saved', settings: s });
});

// ---------- Products ----------
router.get('/products', async (req, res) => {
  const [rows] = await pool.query(`SELECT p.*,
      (SELECT COUNT(*) FROM qr_codes q WHERE q.product_id = p.id) AS codes_total,
      (SELECT COUNT(*) FROM qr_codes q WHERE q.product_id = p.id AND q.status='REDEEMED') AS codes_redeemed
    FROM products p ORDER BY p.id DESC`);
  res.json(rows);
});

router.post('/products', async (req, res) => {
  const name = String(req.body.name || '').trim();
  const sku = String(req.body.sku || '').trim().toUpperCase();
  const s = await getSettings();
  const points = req.body.points === '' || req.body.points === undefined ? s.default_product_points : positiveInt(req.body.points);
  if (!name || !sku || !points) return res.status(400).json({ error: 'Name, SKU and a positive points value are required' });
  try {
    const [r] = await pool.query('INSERT INTO products (name, sku, points) VALUES (?, ?, ?)', [name, sku, points]);
    res.status(201).json({ id: r.insertId, message: 'Product added' });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'A product with this SKU already exists' });
    throw e;
  }
});

router.put('/products/:id', async (req, res) => {
  const points = positiveInt(req.body.points);
  const isActive = req.body.isActive ? 1 : 0;
  if (!points) return res.status(400).json({ error: 'Points must be a positive whole number' });
  // Changing points only affects NEW batches; already printed codes keep their value.
  await pool.query('UPDATE products SET points = ?, is_active = ? WHERE id = ?', [points, isActive, req.params.id]);
  res.json({ message: 'Product updated (applies to new QR batches only)' });
});

// ---------- QR batches ----------
router.get('/batches', async (req, res) => {
  const [rows] = await pool.query(`SELECT b.*, p.name AS product_name, p.sku,
      (SELECT COUNT(*) FROM qr_codes q WHERE q.batch_id = b.id AND q.status='REDEEMED') AS redeemed,
      (SELECT COUNT(*) FROM qr_codes q WHERE q.batch_id = b.id AND q.status='VOID') AS voided
    FROM qr_batches b JOIN products p ON p.id = b.product_id ORDER BY b.id DESC`);
  res.json(rows);
});

router.post('/batches', async (req, res) => {
  const productId = positiveInt(req.body.productId);
  const quantity = positiveInt(req.body.quantity);
  const note = String(req.body.note || '').slice(0, 255) || null;
  if (!productId || !quantity) return res.status(400).json({ error: 'Choose a product and a quantity' });
  if (quantity > MAX_BATCH) return res.status(400).json({ error: `Maximum ${MAX_BATCH} codes per batch` });

  const [[product]] = await pool.query('SELECT * FROM products WHERE id = ?', [productId]);
  if (!product) return res.status(404).json({ error: 'Product not found' });
  if (!product.is_active) return res.status(400).json({ error: 'Product is inactive' });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [b] = await conn.query(
      'INSERT INTO qr_batches (product_id, quantity, points_each, note, created_by) VALUES (?, ?, ?, ?, ?)',
      [productId, quantity, product.points, note, req.user.id]
    );
    // Generate unique codes. The UNIQUE index is the final guard against duplicates.
    const codes = new Set();
    while (codes.size < quantity) codes.add(generateCode());
    const values = [...codes].map((c) => [c, b.insertId, productId, product.points]);
    for (let i = 0; i < values.length; i += 1000) {
      await conn.query('INSERT INTO qr_codes (code, batch_id, product_id, points) VALUES ?', [values.slice(i, i + 1000)]);
    }
    await conn.commit();
    res.status(201).json({ batchId: b.insertId, message: `${quantity} QR codes created for ${product.name}` });
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
});

router.get('/batches/:id/codes', async (req, res) => {
  const [rows] = await pool.query(`SELECT q.code, q.status, q.points, q.redeemed_at, u.email AS redeemed_by
      FROM qr_codes q LEFT JOIN users u ON u.id = q.redeemed_by
     WHERE q.batch_id = ? ORDER BY q.id`, [req.params.id]);
  res.json(rows);
});

// Cancel every unused code in a batch (e.g. a box of stickers was stolen)
router.post('/batches/:id/void', async (req, res) => {
  const [r] = await pool.query("UPDATE qr_codes SET status='VOID' WHERE batch_id = ? AND status='ACTIVE'", [req.params.id]);
  res.json({ message: `${r.affectedRows} unused codes cancelled` });
});

// Printable PDF: 4 x 5 QR stickers per A4 page
router.get('/batches/:id/pdf', async (req, res) => {
  const [[batch]] = await pool.query(
    'SELECT b.*, p.name AS product_name, p.sku FROM qr_batches b JOIN products p ON p.id=b.product_id WHERE b.id = ?',
    [req.params.id]);
  if (!batch) return res.status(404).json({ error: 'Batch not found' });
  const [codes] = await pool.query("SELECT code, points FROM qr_codes WHERE batch_id = ? AND status='ACTIVE' ORDER BY id", [batch.id]);

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="batch-${batch.id}-${batch.sku}.pdf"`);
  const doc = new PDFDocument({ size: 'A4', margin: 30 });
  doc.pipe(res);

  const cols = 4, rows = 5, cellW = (595 - 60) / cols, cellH = (842 - 60) / rows, qrSize = 100;
  for (let i = 0; i < codes.length; i++) {
    if (i > 0 && i % (cols * rows) === 0) doc.addPage();
    const pos = i % (cols * rows);
    const x = 30 + (pos % cols) * cellW;
    const y = 30 + Math.floor(pos / cols) * cellH;
    const png = await QRCode.toBuffer(redeemUrl(codes[i].code), { margin: 1, width: 300, errorCorrectionLevel: 'M' });
    doc.rect(x + 2, y + 2, cellW - 4, cellH - 4).dash(3, { space: 3 }).stroke().undash();
    doc.image(png, x + (cellW - qrSize) / 2, y + 12, { width: qrSize });
    doc.fontSize(8).text(batch.product_name, x + 4, y + 118, { width: cellW - 8, align: 'center' });
    doc.fontSize(9).text(`Scan & earn ${codes[i].points} pts`, { width: cellW - 8, align: 'center' });
    doc.font('Courier').fontSize(8).text(codes[i].code, { width: cellW - 8, align: 'center' }).font('Helvetica');
  }
  if (!codes.length) doc.fontSize(14).text('No unused codes in this batch.');
  doc.end();
});

// ---------- Discount vouchers ----------
const voucherSelect = `SELECT v.*, u.name, u.email, u.phone,
    CASE WHEN v.status = 'ACTIVE' AND v.expires_at < NOW() THEN 'EXPIRED' ELSE v.status END AS display_status
  FROM vouchers v JOIN users u ON u.id = v.user_id`;

router.get('/vouchers', async (req, res) => {
  const status = String(req.query.status || '');
  let where = '';
  if (status === 'ACTIVE') where = "WHERE v.status='ACTIVE' AND v.expires_at >= NOW()";
  else if (status === 'EXPIRED') where = "WHERE v.status='ACTIVE' AND v.expires_at < NOW()";
  else if (['USED', 'CANCELLED'].includes(status)) where = `WHERE v.status='${status}'`; // value is from a fixed list
  const [rows] = await pool.query(`${voucherSelect} ${where} ORDER BY v.id DESC LIMIT 300`);
  res.json(rows);
});

// Shop counter / billing: look up the code the customer shows
router.get('/vouchers/lookup/:code', async (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const [[v]] = await pool.query(`${voucherSelect} WHERE v.code = ?`, [code]);
  if (!v) return res.status(404).json({ error: 'No voucher with this code' });
  res.json(v);
});

// Mark a voucher as used on an order. Atomic: a voucher can be used only once.
router.post('/vouchers/:id/use', async (req, res) => {
  const orderRef = String(req.body.orderRef || '').trim().slice(0, 100);
  if (!orderRef) return res.status(400).json({ error: 'Enter the invoice / order number' });
  const [r] = await pool.query(
    `UPDATE vouchers SET status='USED', used_at=NOW(), order_ref=?, processed_by=?
      WHERE id=? AND status='ACTIVE' AND expires_at >= NOW()`,
    [orderRef, req.user.id, req.params.id]);
  if (!r.affectedRows) return res.status(409).json({ error: 'Voucher is already used, cancelled or expired' });
  res.json({ message: 'Discount applied - voucher marked as used' });
});

// Cancel = give the points back to the customer
router.post('/vouchers/:id/cancel', async (req, res) => {
  const note = String(req.body.note || '').slice(0, 255) || null;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[v]] = await conn.query('SELECT * FROM vouchers WHERE id = ? FOR UPDATE', [req.params.id]);
    if (!v || v.status !== 'ACTIVE') { await conn.rollback(); return res.status(409).json({ error: 'Only unused vouchers can be cancelled' }); }
    await conn.query("UPDATE vouchers SET status='CANCELLED', note=?, processed_by=? WHERE id=?", [note, req.user.id, v.id]);
    await conn.query('UPDATE users SET points = points + ? WHERE id = ?', [v.points, v.user_id]);
    await conn.query("INSERT INTO point_transactions (user_id, type, points, voucher_id) VALUES (?, 'REFUND', ?, ?)",
      [v.user_id, v.points, v.id]);
    await conn.commit();
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
  res.json({ message: 'Voucher cancelled and points returned to the customer' });
});

// ---------- Customers & fraud monitoring ----------
router.get('/customers', async (req, res) => {
  const [rows] = await pool.query(`SELECT u.id, u.name, u.email, u.phone, u.points, u.is_blocked, u.created_at,
      (SELECT COUNT(*) FROM qr_codes q WHERE q.redeemed_by = u.id) AS scans,
      (SELECT COUNT(*) FROM scan_attempts a WHERE a.user_id = u.id AND a.result <> 'SUCCESS'
          AND a.created_at > NOW() - INTERVAL 1 DAY) AS failed_24h
    FROM users u WHERE u.role='customer' ORDER BY failed_24h DESC, u.id DESC LIMIT 500`);
  res.json(rows);
});

router.post('/customers/:id/block', async (req, res) => {
  const block = req.body.block ? 1 : 0;
  await pool.query("UPDATE users SET is_blocked = ? WHERE id = ? AND role='customer'", [block, req.params.id]);
  res.json({ message: block ? 'Customer blocked' : 'Customer unblocked' });
});

router.get('/attempts', async (req, res) => {
  const [rows] = await pool.query(`SELECT a.*, u.email FROM scan_attempts a LEFT JOIN users u ON u.id = a.user_id
    ORDER BY a.id DESC LIMIT 200`);
  res.json(rows);
});

module.exports = router;
