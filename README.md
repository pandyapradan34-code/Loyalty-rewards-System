# 🎁 Customer Loyalty Rewards System

A web app for a factory that sells products in boxes. Every box carries a **unique, one-time QR code**.
Customers scan it with their phone, collect points in their account, and convert points into a
**discount voucher** for their next purchase. The factory owner manages products, prints QR stickers,
sets the points-to-money rate, applies vouchers at billing and watches for fraud.

The system is **two separate apps**, each in its own folder and running as its own server.
Both apps share one MySQL database.

| Folder | Runs at | Pages | Who |
|--------|---------|-------|-----|
| `customer-app/` | http://localhost:3000 | `/login`, `/signup`, `/home`, `/scan`, `/rewards`, `/history`, `/profile`, `/redeem?code=…` | Buyers of the product (mobile-first) |
| `owner-app/` | http://localhost:4000 | `/login`, `/` (dashboard), `/products`, `/batches`, `/vouchers`, `/customers`, `/activity`, `/settings` | Factory owner (desktop dashboard) |
| `shared/` | – | database connection, reward logic, login, DB scripts | used by both |

Each app has its own login and its own API. Owner APIs do not exist in the customer app at all,
so a customer cannot reach them even by guessing URLs.

## Features

**Customer app**
- Sign up / sign in (name, email, optional mobile, password) and edit profile
- Scan the QR on a box: in-app camera scanner, upload a photo of the QR, phone camera link, or type the code
- Home screen with points balance and its rupee value, active vouchers and recent activity
- Convert points into a discount voucher (e.g. `RWD-7KQ2-M9XA`) to use on the next purchase
- Full points history

**Owner portal**
- Add products and set points per box (default 100)
- Generate a batch of unique QR codes for a product and download a **printable A4 PDF** of stickers
- Set the conversion rate, e.g. **1000 points = ₹20**, minimum voucher value and voucher validity
- Check a customer's voucher code at billing, mark it used with the invoice number, or cancel it (points refunded)
- Dashboard: codes printed/redeemed, points issued, discount given, scans per day, per-product stats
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
| Frontend | Plain HTML, CSS and JavaScript (served by Express), `html5-qrcode` for in-app scanning |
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



### Try the full flow
1. Owner: **Products** → add a product → **QR codes** → generate 20 codes → **PDF**
2. Customer (other browser / incognito): **Scan** → camera, photo upload, or paste a code from **QR codes → View codes**
3. Scan the same code again → "already used"
4. Customer: **Rewards** → convert points → voucher code
5. Owner: **Discount vouchers** → enter the code → **Mark used** with an invoice number

### Scanning with a real phone (same Wi-Fi)
QR codes (made by the owner app) contain `CUSTOMER_APP_URL/redeem?code=...`. `localhost` does not work on a phone, so set
`CUSTOMER_APP_URL` in `.env` to your laptop's Wi-Fi IP (e.g. `http://192.168.1.5:3000`, find it with
`ipconfig` on Windows), restart, then generate a **new** batch. Browsers only allow the in-app camera on
`https` or `localhost`; on a phone over plain `http`, use the phone's camera app (the QR is a link) or the
**Photo** upload button.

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
