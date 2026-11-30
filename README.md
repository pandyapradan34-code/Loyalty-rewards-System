# 🎁 Customer Loyalty Rewards System

A web app for a factory that sells products in boxes. Every box carries a **unique, one-time QR code**.
Customers scan it with their phone, collect points in their account, and convert points to money
(paid to their **UPI ID**). The factory owner manages products, prints QR stickers, sets the
points-to-money rate, approves payouts and watches for fraud from an admin dashboard.

## Features

**Customer side**
- Sign up / log in with email and password
- Scan the QR on a box (phone camera opens the app link) or type the 16-character code printed under it
- See balance, its rupee value, and full points history
- Convert points to money → withdrawal request to a UPI ID (minimum amount applies)

**Owner (admin) side**
- Add products and set points per box (default 100)
- Generate a batch of unique QR codes for a product and download a **printable A4 PDF** of stickers
- Set the conversion rate, e.g. **1000 points = ₹20**, and the minimum withdrawal (₹50)
- Approve (mark paid with UPI reference) or reject (auto-refund) withdrawal requests
- Dashboard: codes printed/redeemed, points issued, money paid, scans per day, per-product stats
- Fraud monitoring: scan log of every attempt, failed-scan counts per customer, block a customer,
  cancel all unused codes in a batch

## Tech stack

| Layer | Choice |
|-------|--------|
| Backend | Node.js 18+, Express 5 |
| Database | MySQL 8 (also works with MariaDB 10.6+) |
| Auth | bcrypt password hashing, JWT tokens |
| QR / PDF | `qrcode`, `pdfkit` |
| Security | `helmet`, `express-rate-limit`, parameterised SQL |
| Frontend | Plain HTML, CSS and JavaScript (served by Express) |
| Tests | Node's built-in test runner + `supertest` |

See [ARCHITECTURE.md](ARCHITECTURE.md) for reasons, data model and diagrams.

## Setup and run (local)

Prerequisites: **Node.js 18+**, **MySQL 8** running locally, **Git**.

```bash
git clone https://github.com/pandyapradan34-code/Loyalty-rewards-System.git
cd Loyalty-rewards-System
npm install

# create your config (then edit .env: MySQL password, JWT_SECRET, admin login)
cp .env.example .env        # Windows: copy .env.example .env

npm run db:init             # creates database + tables
npm run seed:admin          # creates the owner account from ADMIN_EMAIL / ADMIN_PASSWORD
npm start                   # http://localhost:3000
```

- Owner: log in at http://localhost:3000 with `ADMIN_EMAIL` / `ADMIN_PASSWORD` → Owner Dashboard
- Customer: click **Create account** on the same page

### Try the full flow
1. As owner: **Products** → add a product → **QR Batches** → generate 20 codes → **PDF**
2. As customer (another browser / incognito): scan a QR from the PDF with your phone,
   or copy a code from **QR Batches → Codes** and paste it into "Enter code from the box"
3. Scan the same code again → "already used"
4. Request a withdrawal → as owner, **Withdrawals** → Mark paid / Reject

### Scanning with a real phone (same Wi-Fi)
QR codes contain `APP_URL/redeem.html?code=...`. `localhost` does not work on a phone, so set
`APP_URL` in `.env` to your laptop's Wi-Fi IP (e.g. `http://192.168.1.5:3000`, find it with
`ipconfig` on Windows), restart, then generate a **new** batch.

## Tests

```bash
npm test
```
Runs unit tests (code generation, money conversion, validation) and API tests against a separate
database `<DB_NAME>_test` (created automatically). See [TEST_PLAN.md](TEST_PLAN.md) for the
manual test plan and results.

## Project documents
- [ASSUMPTIONS.md](ASSUMPTIONS.md) – every gap filled and why
- [ARCHITECTURE.md](ARCHITECTURE.md) – stack reasons, data model, diagrams
- [AI_LOG.md](AI_LOG.md) – key AI prompts and the mistakes caught
- [TEST_PLAN.md](TEST_PLAN.md) – manual test plan with results

## Deployed link
Not deployed yet – runs locally (see above).
