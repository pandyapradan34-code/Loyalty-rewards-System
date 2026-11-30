# Test Plan and Results

Testing has two parts:
1. **Automated tests**, run with `npm test`. There are 22 tests and all pass.
2. A **manual test plan** covering 14 end-to-end scenarios, run in the browser against both apps. All pass.

---

## 1. Automated tests

```bash
npm test
```

- `tests/rewards.test.js` has unit tests for the pure logic. No database is needed.
- `tests/api.test.js` has API tests that call **both apps** (`customer-app` and `owner-app`) with `supertest`. They use a separate database, `<DB_NAME>_test`, which is created automatically, so real data is never touched. If MySQL isn't running, these tests are skipped.

**Result: 22 passed, 0 failed.**

| # | File | Test | Proves | Result |
|---|------|------|--------|--------|
| 1 | rewards | Code is 16 characters from the safe alphabet | Codes are hard to guess and easy to type | ✅ |
| 2 | rewards | 10,000 generated codes are all different | No duplicate codes | ✅ |
| 3 | rewards | Code input normalised (spaces, dashes, lowercase) | Manual typing works | ✅ |
| 4 | rewards | Bad formats rejected, including SQL-injection-like input | Input validation | ✅ |
| 5 | rewards | 1000 points = ₹20 | Conversion maths | ✅ |
| 6 | rewards | Conversion rounds **down** | The factory never over-pays | ✅ |
| 7 | rewards | Negative or fractional points rejected | Input validation | ✅ |
| 8 | rewards | Rupee formatting | Display | ✅ |
| 9 | rewards | Voucher code format `RWD-XXXX-XXXX` | Voucher codes | ✅ |
| 10 | rewards | Code extracted from a full scanned URL | Camera scan of the QR link works | ✅ |
| 11 | api | Code redeemed once; a second scan gives 409 | **No code reuse** | ✅ |
| 12 | api | A code used by customer A can't be used by customer B | **No code reuse** | ✅ |
| 13 | api | **10 simultaneous redeems of one code: exactly 1 succeeds, and points are given once** | **Race condition is handled** | ✅ |
| 14 | api | Made-up code gives 404, bad format gives 400, cancelled batch gives 410 | Fraud handling | ✅ |
| 15 | api | The 11th redeem attempt within a minute gives 429 | Brute-force protection | ✅ |
| 16 | api | Voucher below the minimum is rejected; more points than the balance is rejected; a valid voucher deducts points; it can be used only once; cancelling refunds the points | Voucher life cycle | ✅ |
| 17 | api | A customer can't log in to the owner portal, and the owner can't log in to the customer app | Separate portals | ✅ |
| 18 | api | Profile can be viewed and updated; an invalid mobile number is rejected | Profile | ✅ |
| 19 | api | Redeem works with the full scanned QR URL | QR link flow | ✅ |
| 20 | api | Each app serves only its own pages and APIs (owner APIs give 404 on the customer app) | Separate apps | ✅ |
| 21 | api | Customer calling the owner API gives 403; no token gives 401; a blocked customer gets 403 on redeem | Access control | ✅ |
| 22 | api | Owner changes the rate; batch PDF downloads | Owner settings, printing | ✅ |

---

## 2. Manual test plan

**Setup:** fresh database (`npm run db:init`, `npm run seed:admin`); customer app on :3000 and owner portal on :4000, both started from their own folders; Chromium browser; default settings.
**Date run:** 30 Nov 2026.

| # | Scenario | Steps | Expected | Actual result | Pass |
|---|----------|-------|----------|---------------|------|
| M1 | Weak password | Customer sign-up with password `abc12` | Rejected | "Password must be at least 8 characters" | ✅ |
| M2 | Separate logins | Owner signs in at :4000/login, then tries the same login at :3000/login | Owner dashboard opens; customer app refuses | Dashboard opened at :4000/. The customer app showed "Wrong email or password". | ✅ |
| M3 | Add product | Owner adds "Teddy Bear Large", SKU `TB-L`, points left blank | Saved with the default 100 points | Row: Teddy Bear Large · TB-L · 100 · ACTIVE | ✅ |
| M4 | Printable QR sheet | Generate 24 codes and click **PDF** | A4 PDF with 20 stickers per page | PDF downloaded with 2 pages (20 + 4 stickers). Each sticker has the QR, product name, points and code text. | ✅ |
| M5 | Scan while logged out | Open the QR link `/redeem?code=…` while signed out | Asked to sign in, then points added automatically | Redirected to /login, signed up, came back to the redeem page: "+100 points!" | ✅ |
| M6 | Reuse a code | Open the same QR link again | Rejected | "This code has already been used" | ✅ |
| M7 | Manual entry | Type a code in lowercase with spaces (`kv7j rmuk …`) | Accepted | "+100 points!" | ✅ |
| M8 | Change the rate | Owner Settings: 1000 points = ₹20, minimum ₹20 | Customer sees the new rate | Owner: "Settings saved". Customer Rewards page: "1000 points = ₹20.00 · Minimum voucher ₹20.00" | ✅ |
| M9 | Convert to discount | Customer converts 1000 points | Voucher created; balance drops by 1000 | Balance 1,100 → 100 pts. Voucher `RWD-8XBQ-DRX7`, ₹20.00 OFF, ACTIVE, valid till 28 Feb 2027 | ✅ |
| M10 | Apply at billing | Owner: Discount vouchers → Check code → Mark used with `INV-1043` | Customer sees it as used | Owner: "Discount applied – voucher marked as used". Customer: USED · Order INV-1043 | ✅ |
| M11 | Cancel a voucher | Customer creates a 2nd voucher; owner cancels it | Points refunded | Owner: "Voucher cancelled and points returned". Customer balance 100 → 1,100; voucher shows CANCELLED | ✅ |
| M12 | Fraud monitoring | A customer types 6 wrong codes | Owner sees a warning and the log | Customers page lists Karan **first** with ⚠️ 6 failed scans. Scan activity shows 6 INVALID rows. | ✅ |
| M13 | Block a customer | Owner blocks Karan; Karan tries to sign in and use the app | Customer can't use the app | Sign-in shows "Your account has been blocked. Contact support." API test #21 confirms redeem gives 403. | ✅ |
| M14 | Cancel a stolen batch | Owner clicks **Cancel unused** on the batch; customer scans an unused code from it | Rejected | "This code has been cancelled by the company" | ✅ |

### Issues found during testing (and fixed)
| Issue | Found by | Fix |
|-------|----------|-----|
| Pool deadlock with 10 simultaneous scans | Automated test #13 hung | Release the connection before logging (AI_LOG #3) |
| 429 errors in the test suite | Automated tests | Auth rate limit made configurable for tests (AI_LOG #6) |
| Dashboard chart showed scans on two days | Manual check of the dashboard screenshot | Dates compared as `YYYY-MM-DD` text (AI_LOG #9) |
| `Unknown column` errors after updating | Manual run on my laptop | Rebuild the database after a schema change (AI_LOG #8, README troubleshooting) |

### Not tested
- A real phone camera over Wi-Fi with https. Browsers block the camera on plain http, so it was tested on localhost; photo upload and the phone camera app link are the fallbacks.
- Load beyond 10 simultaneous requests.
