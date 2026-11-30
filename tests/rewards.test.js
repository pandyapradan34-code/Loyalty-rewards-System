// Unit tests for pure logic - no database needed
const test = require('node:test');
const assert = require('node:assert');
const r = require('../shared/lib/rewards');

test('generateCode makes 16-character codes from the safe alphabet', () => {
  const code = r.generateCode();
  assert.strictEqual(code.length, 16);
  assert.ok(r.isValidCodeFormat(code));
});

test('10,000 generated codes are all different', () => {
  const set = new Set();
  for (let i = 0; i < 10000; i++) set.add(r.generateCode());
  assert.strictEqual(set.size, 10000);
});

test('normalizeCode accepts spaces, dashes and lowercase', () => {
  assert.strictEqual(r.normalizeCode(' abcd-efgh jkmn pqrs '), 'ABCDEFGHJKMNPQRS');
});

test('isValidCodeFormat rejects bad input', () => {
  assert.strictEqual(r.isValidCodeFormat('SHORT'), false);
  assert.strictEqual(r.isValidCodeFormat('ABCDEFGHJKMNPQR0'), false); // 0 is not in the alphabet
  assert.strictEqual(r.isValidCodeFormat("' OR 1=1 --xxxxx"), false);
});

test('pointsToPaise: 1000 points = Rs 20', () => {
  assert.strictEqual(r.pointsToPaise(1000, 1000, 2000), 2000);
  assert.strictEqual(r.pointsToPaise(2500, 1000, 2000), 5000);
  assert.strictEqual(r.pointsToPaise(0, 1000, 2000), 0);
});

test('pointsToPaise rounds DOWN (never overpays)', () => {
  // 1 point = 2 paise; 333 points at 100 pts = Rs 1 -> 333 paise exactly; 1 pt at 1000=Rs20 -> 2 paise
  assert.strictEqual(r.pointsToPaise(1, 1000, 2000), 2);
  assert.strictEqual(r.pointsToPaise(1, 3, 1), 0);
  assert.strictEqual(r.pointsToPaise(5, 3, 1), 1);
});

test('pointsToPaise rejects negative / fractional points', () => {
  assert.throws(() => r.pointsToPaise(-5, 1000, 2000));
  assert.throws(() => r.pointsToPaise(1.5, 1000, 2000));
  assert.throws(() => r.pointsToPaise(10, 0, 2000));
});

test('formatRupees', () => {
  assert.strictEqual(r.formatRupees(2050), '₹20.50');
  assert.strictEqual(r.formatRupees(5000), '₹50.00');
});

test('voucher codes look like RWD-XXXX-XXXX', () => {
  assert.match(r.generateVoucherCode(), /^RWD-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
});

test('extractCode reads a full scanned URL or a bare code', () => {
  assert.strictEqual(r.extractCode('http://192.168.1.5:3000/redeem?code=ABCDEFGHJKMNPQRS'), 'ABCDEFGHJKMNPQRS');
  assert.strictEqual(r.extractCode('abcd efgh jkmn pqrs'), 'ABCDEFGHJKMNPQRS');
});
