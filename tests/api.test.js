// Integration tests: run the real API against a separate MySQL test database.
// Needs MySQL running and DB_* values in .env. Uses DB "<DB_NAME>_test" so real data is never touched.
require('dotenv').config({ quiet: true });
process.env.DB_NAME = (process.env.DB_NAME || 'loyalty_rewards') + '_test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.REDEEM_RATE_LIMIT = '10';
process.env.AUTH_RATE_LIMIT = '1000'; // tests create many accounts from one IP

const test = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

let request, customerApp, ownerApp, pool, admin;
const uid = Date.now();
let dbReady = true;

test.before(async () => {
  try {
    execFileSync(process.execPath, [path.join(__dirname, '..', 'shared', 'scripts', 'init-db.js')], { env: process.env, stdio: 'pipe' });
  } catch (e) {
    dbReady = false;
    console.log('MySQL not available - skipping API tests:', e.stderr?.toString().trim());
    return;
  }
  request = require('supertest');
  customerApp = require('../customer-app/app');
  ownerApp = require('../owner-app/app');
  pool = require('../shared/db');
  await pool.query("UPDATE settings SET value='1000' WHERE name='conversion_points'");
  await pool.query("UPDATE settings SET value='2000' WHERE name='conversion_paise'");
  await pool.query("UPDATE settings SET value='5000' WHERE name='min_convert_paise'");

  // create an admin directly
  const bcrypt = require('bcryptjs');
  await pool.query("INSERT INTO users (name,email,password_hash,role) VALUES ('Admin',?,?,'admin')",
    [`admin${uid}@test.com`, await bcrypt.hash('adminpass1', 4)]);
  const res = await request(ownerApp).post('/api/auth/admin/login').send({ email: `admin${uid}@test.com`, password: 'adminpass1' });
  admin = res.body.token;
});

test.after(async () => { if (pool) await pool.end(); });

async function newCustomer(tag) {
  const res = await call.post('/api/auth/customer/register')
    .send({ name: 'Cust ' + tag, email: `c${tag}${uid}@test.com`, password: 'password123' });
  assert.strictEqual(res.status, 201);
  return res.body.token;
}

async function newBatch(qty, points = 100) {
  const p = await call.post('/api/admin/products').set('Authorization', 'Bearer ' + admin)
    .send({ name: 'Toy ' + Math.random(), sku: 'SKU' + Date.now() + Math.floor(Math.random() * 1e6), points });
  assert.strictEqual(p.status, 201);
  const b = await call.post('/api/admin/batches').set('Authorization', 'Bearer ' + admin)
    .send({ productId: p.body.id, quantity: qty });
  assert.strictEqual(b.status, 201);
  const c = await call.get(`/api/admin/batches/${b.body.batchId}/codes`).set('Authorization', 'Bearer ' + admin);
  return { batchId: b.body.batchId, codes: c.body.map((x) => x.code) };
}

// Send each request to the app that owns that API (owner routes live ONLY in owner-app)
const isOwner = (url) => url.startsWith('/api/admin') || url.startsWith('/api/auth/admin');
const call = {
  get: (url) => request(isOwner(url) ? ownerApp : customerApp).get(url),
  post: (url) => request(isOwner(url) ? ownerApp : customerApp).post(url),
  put: (url) => request(isOwner(url) ? ownerApp : customerApp).put(url),
};

const auth = (t) => ({ Authorization: 'Bearer ' + t });

test('a code can be redeemed once, second scan is rejected', async (t) => {
  if (!dbReady) return t.skip();
  const cust = await newCustomer('once');
  const { codes } = await newBatch(1, 100);
  const first = await call.post('/api/customer/redeem').set(auth(cust)).send({ code: codes[0] });
  assert.strictEqual(first.status, 200);
  assert.strictEqual(first.body.balance, 100);
  const second = await call.post('/api/customer/redeem').set(auth(cust)).send({ code: codes[0] });
  assert.strictEqual(second.status, 409);
});

test('a code used by one customer cannot be used by another', async (t) => {
  if (!dbReady) return t.skip();
  const a = await newCustomer('a'); const b = await newCustomer('b');
  const { codes } = await newBatch(1);
  assert.strictEqual((await call.post('/api/customer/redeem').set(auth(a)).send({ code: codes[0] })).status, 200);
  assert.strictEqual((await call.post('/api/customer/redeem').set(auth(b)).send({ code: codes[0] })).status, 409);
});

test('10 simultaneous redeems of the same code -> only 1 succeeds', async (t) => {
  if (!dbReady) return t.skip();
  const customers = await Promise.all([...Array(10)].map((_, i) => newCustomer('race' + i)));
  const { codes } = await newBatch(1, 100);
  const results = await Promise.all(customers.map((c) =>
    call.post('/api/customer/redeem').set(auth(c)).send({ code: codes[0] })));
  assert.strictEqual(results.filter((r) => r.status === 200).length, 1);
  const [[row]] = await pool.query("SELECT SUM(points) AS s FROM point_transactions WHERE type='EARN' AND qr_code_id=(SELECT id FROM qr_codes WHERE code=?)", [codes[0]]);
  assert.strictEqual(Number(row.s), 100);
});

test('made-up and cancelled codes are rejected', async (t) => {
  if (!dbReady) return t.skip();
  const cust = await newCustomer('fake');
  assert.strictEqual((await call.post('/api/customer/redeem').set(auth(cust)).send({ code: 'ABCDEFGHJKMNPQRS' })).status, 404);
  assert.strictEqual((await call.post('/api/customer/redeem').set(auth(cust)).send({ code: 'hello' })).status, 400);
  const { batchId, codes } = await newBatch(2);
  await call.post(`/api/admin/batches/${batchId}/void`).set(auth(admin));
  assert.strictEqual((await call.post('/api/customer/redeem').set(auth(cust)).send({ code: codes[1] })).status, 410);
});

test('rate limit: 11th redeem attempt in a minute is blocked', async (t) => {
  if (!dbReady) return t.skip();
  const cust = await newCustomer('rl');
  let last;
  for (let i = 0; i < 11; i++) last = await call.post('/api/customer/redeem').set(auth(cust)).send({ code: 'ZZZZZZZZZZZZZZZZ' });
  assert.strictEqual(last.status, 429);
});

test('voucher: below minimum rejected, valid one deducts points, used once, cancel refunds', async (t) => {
  if (!dbReady) return t.skip();
  const cust = await newCustomer('vc');
  const { codes } = await newBatch(10, 100); // 10 boxes x 100 pts = 1000 pts = Rs 20
  for (const c of codes) await call.post('/api/customer/redeem').set(auth(cust)).send({ code: c });
  // Rs 20 is below the Rs 50 minimum used in this test
  const small = await call.post('/api/customer/vouchers').set(auth(cust)).send({ points: 1000 });
  assert.strictEqual(small.status, 400);
  assert.match(small.body.error, /Minimum/);
  await pool.query("UPDATE settings SET value = '100' WHERE name = 'min_convert_paise'");
  const tooMany = await call.post('/api/customer/vouchers').set(auth(cust)).send({ points: 5000 });
  assert.match(tooMany.body.error, /enough points/);
  // two vouchers: 400 pts = Rs 8 and 400 pts = Rs 8
  const v1 = await call.post('/api/customer/vouchers').set(auth(cust)).send({ points: 400 });
  const v2 = await call.post('/api/customer/vouchers').set(auth(cust)).send({ points: 400 });
  await pool.query("UPDATE settings SET value = '5000' WHERE name = 'min_convert_paise'");
  assert.strictEqual(v1.status, 201, JSON.stringify(v1.body));
  assert.match(v1.body.code, /^RWD-/);
  let s = await call.get('/api/customer/summary').set(auth(cust));
  assert.strictEqual(s.body.points, 200);

  // owner looks it up and marks it used - second use must fail
  const look = await call.get('/api/admin/vouchers/lookup/' + v1.body.code.toLowerCase()).set(auth(admin));
  assert.strictEqual(look.body.amount_paise, 800);
  const use1 = await call.post(`/api/admin/vouchers/${look.body.id}/use`).set(auth(admin)).send({ orderRef: 'INV-1' });
  assert.strictEqual(use1.status, 200);
  const use2 = await call.post(`/api/admin/vouchers/${look.body.id}/use`).set(auth(admin)).send({ orderRef: 'INV-2' });
  assert.strictEqual(use2.status, 409);

  // cancelling the second voucher refunds its points; used voucher cannot be cancelled
  const look2 = await call.get('/api/admin/vouchers/lookup/' + v2.body.code).set(auth(admin));
  assert.strictEqual((await call.post(`/api/admin/vouchers/${look2.body.id}/cancel`).set(auth(admin)).send({})).status, 200);
  assert.strictEqual((await call.post(`/api/admin/vouchers/${look.body.id}/cancel`).set(auth(admin)).send({})).status, 409);
  s = await call.get('/api/customer/summary').set(auth(cust));
  assert.strictEqual(s.body.points, 600);
});

test('customer and owner logins are separate portals', async (t) => {
  if (!dbReady) return t.skip();
  await newCustomer('portal');
  const custOnAdmin = await call.post('/api/auth/admin/login').send({ email: `cportal${uid}@test.com`, password: 'password123' });
  assert.strictEqual(custOnAdmin.status, 401);
  const adminOnCust = await call.post('/api/auth/customer/login').send({ email: `admin${uid}@test.com`, password: 'adminpass1' });
  assert.strictEqual(adminOnCust.status, 401);
  const ok = await call.post('/api/auth/customer/login').send({ email: `cportal${uid}@test.com`, password: 'password123' });
  assert.strictEqual(ok.status, 200);
});

test('profile can be viewed and updated', async (t) => {
  if (!dbReady) return t.skip();
  const cust = await newCustomer('prof');
  const r = await call.put('/api/customer/profile').set(auth(cust)).send({ name: 'New Name', phone: '9876543210' });
  assert.strictEqual(r.status, 200);
  const p = await call.get('/api/customer/profile').set(auth(cust));
  assert.strictEqual(p.body.name, 'New Name');
  assert.strictEqual(p.body.phone, '9876543210');
  assert.strictEqual((await call.put('/api/customer/profile').set(auth(cust)).send({ name: 'X', phone: '12' })).status, 400);
});

test('scanning the full QR URL works too', async (t) => {
  if (!dbReady) return t.skip();
  const cust = await newCustomer('url');
  const { codes } = await newBatch(1);
  const r = await call.post('/api/customer/redeem').set(auth(cust)).send({ code: `http://localhost:3000/redeem?code=${codes[0]}` });
  assert.strictEqual(r.status, 200);
});

test('two separate apps: each serves only its own pages and APIs', async (t) => {
  if (!dbReady) return t.skip();
  for (const url of ['/login', '/signup', '/home', '/scan', '/rewards', '/history', '/profile', '/redeem']) {
    const r = await request(customerApp).get(url);
    assert.strictEqual(r.status, 200, 'customer ' + url);
  }
  assert.strictEqual((await request(customerApp).get('/vendor/html5-qrcode.min.js')).status, 200);
  for (const url of ['/login', '/', '/products', '/batches', '/vouchers', '/customers', '/activity', '/settings']) {
    const r = await request(ownerApp).get(url);
    assert.strictEqual(r.status, 200, 'owner ' + url);
  }
  // owner API does not exist in the customer app, and vice versa
  assert.strictEqual((await request(customerApp).get('/api/admin/stats').set(auth(admin))).status, 404);
  assert.strictEqual((await request(customerApp).post('/api/auth/admin/login').send({})).status, 404);
  assert.strictEqual((await request(ownerApp).post('/api/auth/customer/register').send({})).status, 404);
});

test('customers cannot use admin APIs; blocked customers cannot redeem', async (t) => {
  if (!dbReady) return t.skip();
  const cust = await newCustomer('sec');
  assert.strictEqual((await call.get('/api/admin/stats').set(auth(cust))).status, 403);
  assert.strictEqual((await call.get('/api/customer/summary')).status, 401);
  const [[u]] = await pool.query('SELECT id FROM users WHERE email=?', [`csec${uid}@test.com`]);
  await call.post(`/api/admin/customers/${u.id}/block`).set(auth(admin)).send({ block: true });
  const { codes } = await newBatch(1);
  assert.strictEqual((await call.post('/api/customer/redeem').set(auth(cust)).send({ code: codes[0] })).status, 403);
});

test('admin can change the rate and PDF downloads', async (t) => {
  if (!dbReady) return t.skip();
  const r = await call.put('/api/admin/settings').set(auth(admin))
    .send({ conversionPoints: 1000, conversionRupees: 20, minConvertRupees: 50, defaultProductPoints: 100, voucherValidDays: 90 });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.body.settings.conversion_paise, 2000);
  const { batchId } = await newBatch(3);
  const pdf = await call.get(`/api/admin/batches/${batchId}/pdf`).set(auth(admin));
  assert.strictEqual(pdf.status, 200);
  assert.match(pdf.headers['content-type'], /pdf/);
});
