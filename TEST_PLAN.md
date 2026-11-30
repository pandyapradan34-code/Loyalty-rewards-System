# Test Plan

## Automated tests (`npm test`)

17 tests, all passing.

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
| rewards.test.js | UPI ID validation | ✅ |
| api.test.js | Code redeemed once; second scan → 409 | ✅ |
| api.test.js | Code used by customer A cannot be used by customer B | ✅ |
| api.test.js | **10 simultaneous redeems of one code → exactly 1 succeeds, points given once** | ✅ |
| api.test.js | Made-up code → 404, bad format → 400, cancelled batch → 410 | ✅ |
| api.test.js | 11th redeem attempt in a minute → 429 | ✅ |
| api.test.js | Withdrawal below minimum rejected; more than balance rejected; valid one deducts; reject refunds | ✅ |
| api.test.js | Customer cannot call admin API (403); no token (401); blocked customer cannot redeem (403) | ✅ |
| api.test.js | Admin changes rate; batch PDF downloads | ✅ |

API tests use a separate database (`<DB_NAME>_test`) so real data is never touched.

## Manual test plan

| # | Steps | Expected | Result |
|---|-------|----------|--------|
| M1 | Register a customer with a 5-char password | Error "at least 8 characters" | ✅ |
| M2 | Log in as owner | Opens Owner Dashboard | ✅ |
| M3 | Add product "Teddy Bear Large", SKU TB-L, points blank | Product saved with default 100 pts | ✅ |
| M4 | Generate 24 codes, click PDF | A4 PDF, 20 stickers on page 1, 4 on page 2, each with QR + code | ✅ |
| M5 | Scan a QR with phone (APP_URL set to laptop IP) while logged out | Asked to log in, then points added automatically | ☐ fill in |
| M6 | Scan the same QR again | "This code has already been used" | ☐ |
| M7 | Type a code by hand with spaces/lowercase | Accepted | ☐ |
| M8 | Owner sets 1000 points = ₹20, min ₹50 | Customer page shows new rate | ☐ |
| M9 | Customer withdraws 2500 pts to `name@okaxis` | Balance −2500, request ₹50 PENDING | ☐ |
| M10 | Owner marks paid with reference | Customer sees PAID + reference | ☐ |
| M11 | Owner rejects a request | Points refunded, status REJECTED | ☐ |
| M12 | Type 6 wrong codes as a customer | Owner → Customers shows ⚠️ failed count; Scan Log lists attempts | ☐ |
| M13 | Owner blocks the customer | Customer is logged out / cannot redeem | ☐ |
| M14 | Owner clicks "Cancel unused" on a batch, customer scans one | "cancelled by the company" | ☐ |

<!-- Run M5–M14 yourself before the demo and change ☐ to ✅ (or note what failed). -->
