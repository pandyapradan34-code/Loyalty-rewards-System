// Integration tests: run the real API against a separate MySQL test database.
// Needs MySQL running and DB_* values in .env. Uses DB "<DB_NAME>_test" so real data is never touched.
require('dotenv').config({ quiet: true });
process.env.DB_NAME = (process.env.DB_NAME || 'loyalty_rewards') + '_test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.REDEEM_RATE_LIMIT = '10';

const test = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

let request, app, pool, admin;
const uid = Date.now();
let dbReady = true;

test.before(async () => {
  try {
    execFileSync(process.execPath, [path.join(__dirname, '..', 'src', 'scripts', 'init-db.js')], { env: process.env, stdio: 'pipe' });
  } catch (e) {
    dbReady = false;
    console.log('MySQL not available - skipping API tests:', e.stderr?.toString().trim());
    return;
  }
  request = require('supertest');
  app = require('../src/app');
  pool = require('../src/db');
  await pool.query("UPDATE settings SET value='1000' WHERE name='conversion_points'");
  await pool.query("UPDATE settings SET value='2000' WHERE name='conversion_paise'");
  await pool.query("UPDATE settings SET value='5000' WHERE name='min_withdraw_paise'");

  // create an admin directly
  const bcrypt = require('bcryptjs');
  await pool.query("INSERT INTO users (name,email,password_hash,role) VALUES ('Admin',?,?,'admin')",
    [`admin${uid}@test.com`, await bcrypt.hash('adminpass1', 4)]);
  const res = await request(app).post('/api/auth/login').send({ email: `admin${uid}@test.com`, password: 'adminpass1' });
  admin = res.body.token;
});

test.after(async () => { if (pool) await pool.end(); });

async function newCustomer(tag) {
  const res = await request(app).post('/api/auth/register')
    .send({ name: 'Cust ' + tag, email: `c${tag}${uid}@test.com`, password: 'password123' });
  assert.strictEqual(res.status, 201);
  return res.body.token;
}

async function newBatch(qty, points = 100) {
  const p = await request(app).post('/api/admin/products').set('Authorization', 'Bearer ' + admin)
    .send({ name: 'Toy ' + Math.random(), sku: 'SKU' + Date.now() + Math.floor(Math.random() * 1e6), points });
  assert.strictEqual(p.status, 201);
  const b = await request(app).post('/api/admin/batches').set('Authorization', 'Bearer ' + admin)
    .send({ productId: p.body.id, quantity: qty });
  assert.strictEqual(b.status, 201);
  const c = await request(app).get(`/api/admin/batches/${b.body.batchId}/codes`).set('Authorization', 'Bearer ' + admin);
  return { batchId: b.body.batchId, codes: c.body.map((x) => x.code) };
}

const auth = (t) => ({ Authorization: 'Bearer ' + t });

test('a code can be redeemed once, second scan is rejected', async (t) => {
  if (!dbReady) return t.skip();
  const cust = await newCustomer('once');
  const { codes } = await newBatch(1, 100);
  const first = await request(app).post('/api/customer/redeem').set(auth(cust)).send({ code: codes[0] });
  assert.strictEqual(first.status, 200);
  assert.strictEqual(first.body.balance, 100);
  const second = await request(app).post('/api/customer/redeem').set(auth(cust)).send({ code: codes[0] });
  assert.strictEqual(second.status, 409);
});

test('a code used by one customer cannot be used by another', async (t) => {
  if (!dbReady) return t.skip();
  const a = await newCustomer('a'); const b = await newCustomer('b');
  const { codes } = await newBatch(1);
  assert.strictEqual((await request(app).post('/api/customer/redeem').set(auth(a)).send({ code: codes[0] })).status, 200);
  assert.strictEqual((await request(app).post('/api/customer/redeem').set(auth(b)).send({ code: codes[0] })).status, 409);
});

test('10 simultaneous redeems of the same code -> only 1 succeeds', async (t) => {
  if (!dbReady) return t.skip();
  const customers = await Promise.all([...Array(10)].map((_, i) => newCustomer('race' + i)));
  const { codes } = await newBatch(1, 100);
  const results = await Promise.all(customers.map((c) =>
    request(app).post('/api/customer/redeem').set(auth(c)).send({ code: codes[0] })));
  assert.strictEqual(results.filter((r) => r.status === 200).length, 1);
  const [[row]] = await pool.query("SELECT SUM(points) AS s FROM point_transactions WHERE type='EARN' AND qr_code_id=(SELECT id FROM qr_codes WHERE code=?)", [codes[0]]);
  assert.strictEqual(Number(row.s), 100);
});

test('made-up and cancelled codes are rejected', async (t) => {
  if (!dbReady) return t.skip();
  const cust = await newCustomer('fake');
  assert.strictEqual((await request(app).post('/api/customer/redeem').set(auth(cust)).send({ code: 'ABCDEFGHJKMNPQRS' })).status, 404);
  assert.strictEqual((await request(app).post('/api/customer/redeem').set(auth(cust)).send({ code: 'hello' })).status, 400);
  const { batchId, codes } = await newBatch(2);
  await request(app).post(`/api/admin/batches/${batchId}/void`).set(auth(admin));
  assert.strictEqual((await request(app).post('/api/customer/redeem').set(auth(cust)).send({ code: codes[1] })).status, 410);
});

test('rate limit: 11th redeem attempt in a minute is blocked', async (t) => {
  if (!dbReady) return t.skip();
  const cust = await newCustomer('rl');
  let last;
  for (let i = 0; i < 11; i++) last = await request(app).post('/api/customer/redeem').set(auth(cust)).send({ code: 'ZZZZZZZZZZZZZZZZ' });
  assert.strictEqual(last.status, 429);
});

test('withdrawal: below minimum rejected, valid one deducts points, reject refunds', async (t) => {
  if (!dbReady) return t.skip();
  const cust = await newCustomer('wd');
  const { codes } = await newBatch(10, 100); // 10 boxes x 100 pts = 1000 pts = Rs 20
  for (const c of codes) await request(app).post('/api/customer/redeem').set(auth(cust)).send({ code: c });
  // Rs 20 is below the Rs 50 minimum
  const small = await request(app).post('/api/customer/withdraw').set(auth(cust)).send({ points: 1000, upiId: 'test@okaxis' });
  assert.strictEqual(small.status, 400);
  assert.match(small.body.error, /Minimum/);
  // more points than the balance
  await pool.query('UPDATE settings SET value = ? WHERE name = ?', ['100', 'min_withdraw_paise']);
  const tooMany = await request(app).post('/api/customer/withdraw').set(auth(cust)).send({ points: 5000, upiId: 'test@okaxis' });
  assert.strictEqual(tooMany.status, 400);
  assert.match(tooMany.body.error, /enough points/);
  // valid: 800 pts = Rs 16
  const ok = await request(app).post('/api/customer/withdraw').set(auth(cust)).send({ points: 800, upiId: 'test@okaxis' });
  await pool.query('UPDATE settings SET value = ? WHERE name = ?', ['5000', 'min_withdraw_paise']);
  assert.strictEqual(ok.status, 201, JSON.stringify(ok.body));
  let s = await request(app).get('/api/customer/summary').set(auth(cust));
  assert.strictEqual(s.body.points, 200);
  assert.strictEqual(s.body.withdrawals[0].amount_paise, 1600);
  const rej = await request(app).post(`/api/admin/withdrawals/${s.body.withdrawals[0].id}/reject`).set(auth(admin)).send({ note: 'test' });
  assert.strictEqual(rej.status, 200);
  s = await request(app).get('/api/customer/summary').set(auth(cust));
  assert.strictEqual(s.body.points, 1000);
});

test('customers cannot use admin APIs; blocked customers cannot redeem', async (t) => {
  if (!dbReady) return t.skip();
  const cust = await newCustomer('sec');
  assert.strictEqual((await request(app).get('/api/admin/stats').set(auth(cust))).status, 403);
  assert.strictEqual((await request(app).get('/api/customer/summary')).status, 401);
  const [[u]] = await pool.query('SELECT id FROM users WHERE email=?', [`csec${uid}@test.com`]);
  await request(app).post(`/api/admin/customers/${u.id}/block`).set(auth(admin)).send({ block: true });
  const { codes } = await newBatch(1);
  assert.strictEqual((await request(app).post('/api/customer/redeem').set(auth(cust)).send({ code: codes[0] })).status, 403);
});

test('admin can change the rate and PDF downloads', async (t) => {
  if (!dbReady) return t.skip();
  const r = await request(app).put('/api/admin/settings').set(auth(admin))
    .send({ conversionPoints: 1000, conversionRupees: 20, minWithdrawRupees: 50, defaultProductPoints: 100 });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.body.settings.conversion_paise, 2000);
  const { batchId } = await newBatch(3);
  const pdf = await request(app).get(`/api/admin/batches/${batchId}/pdf`).set(auth(admin));
  assert.strictEqual(pdf.status, 200);
  assert.match(pdf.headers['content-type'], /pdf/);
});
