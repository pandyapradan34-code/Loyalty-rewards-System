# Test Plan

## Automated tests (`npm test`)

22 tests, all passing.

| File | Test | Result |
|------|------|--------|
| rewards.test.js | Code is 16 chars from safe alphabet | ✅ |
| rewards.test.js | 10,000 generated codes are all unique | ✅ |
| rewards.test.js | Code input normalised (spaces, dashes, lowercase) | ✅ |
| rewards.test.js | Bad code formats rejected (incl. SQL-injection-like input) | ✅ |
| rewards.test.js | 1000 points = ₹20 conversion | ✅ |
| rewards.test.js | Conversion rounds down | ✅ |
| rewards.test.js | Negative / fractional points rejected | ✅ |
| rewards.test.js | Rupee formatting | ✅ |
| rewards.test.js | Voucher code format `RWD-XXXX-XXXX` | ✅ |
| rewards.test.js | Code extracted from a full scanned URL | ✅ |
| api.test.js | Code redeemed once; second scan → 409 | ✅ |
| api.test.js | Code used by customer A cannot be used by customer B | ✅ |
| api.test.js | **10 simultaneous redeems of one code → exactly 1 succeeds, points given once** | ✅ |
| api.test.js | Made-up code → 404, bad format → 400, cancelled batch → 410 | ✅ |
| api.test.js | 11th redeem attempt in a minute → 429 | ✅ |
| api.test.js | Voucher below minimum rejected; more than balance rejected; valid one deducts points; used only once; cancel refunds | ✅ |
| api.test.js | Customer cannot sign in to owner portal; owner cannot sign in to customer app | ✅ |
| api.test.js | Profile view / update, invalid mobile rejected | ✅ |
| api.test.js | Redeem works with the full scanned QR URL | ✅ |
| api.test.js | Each app serves only its own pages and APIs (owner APIs → 404 on customer app) | ✅ |
| api.test.js | Customer cannot call admin API (403); no token (401); blocked customer cannot redeem (403) | ✅ |
| api.test.js | Admin changes rate; batch PDF downloads | ✅ |

API tests use a separate database (`<DB_NAME>_test`) so real data is never touched.

## Manual test plan

| # | Steps | Expected | Result |
|---|-------|----------|--------|
| M1 | Register a customer with a 5-char password | Error "at least 8 characters" | ✅ |
| M2 | Sign in at localhost:4000/login as owner; try the same login at localhost:3000/login | Owner dashboard opens; customer app says wrong email or password | ✅ |
| M3 | Add product "Teddy Bear Large", SKU TB-L, points blank | Product saved with default 100 pts | ✅ |
| M4 | Generate 24 codes, click PDF | A4 PDF, 20 stickers on page 1, 4 on page 2, each with QR + code | ✅ |
| M5 | Scan a QR with phone (CUSTOMER_APP_URL set to laptop IP) while logged out | Asked to sign in, then points added automatically | ✅ (tested via link in browser) |
| M6 | Scan the same QR again | "This code has already been used" | ☐ |
| M7 | Type a code by hand with spaces/lowercase | Accepted | ☐ |
| M8 | Owner sets 1000 points = ₹20, min ₹20 | Customer Rewards page shows new rate | ☐ |
| M9 | Customer converts 1000 pts | Voucher `RWD-…` worth ₹20 appears; balance −1000 | ☐ |
| M10 | Owner → Discount vouchers → Check code → Mark used with INV number | Customer sees USED with order number | ☐ |
| M11 | Owner cancels an active voucher | Points refunded, status CANCELLED | ☐ |
| M12 | Type 6 wrong codes as a customer | Owner → Customers shows ⚠️ failed count; Scan Log lists attempts | ☐ |
| M13 | Owner blocks the customer | Customer is logged out / cannot redeem | ☐ |
| M14 | Owner clicks "Cancel unused" on a batch, customer scans one | "cancelled by the company" | ☐ |

<!-- Run M5–M14 yourself before the demo and change ☐ to ✅ (or note what failed). -->
