# 🎁 Customer Loyalty Rewards System

A reward system for a factory that sells products in boxes. Every box carries a **unique, one-time QR code**.
Customers scan it, collect points in their account, and convert points into a **discount voucher** for their
next purchase. The factory owner manages products, prints QR stickers, sets how much points are worth,
applies vouchers at billing and monitors fraud.

The project is **two separate apps**. Each one has its own folder, runs as its own server and has its own login.
Both apps use the same MySQL database.

| Folder | Runs at | Who uses it |
|--------|---------|-------------|
| `customer-app/` | http://localhost:3000 | Customers (mobile-first web app) |
| `owner-app/` | http://localhost:4000 | Factory owner (desktop dashboard) |
| `shared/` | – | Code used by both: DB connection, reward logic, login, DB scripts |

| Customer app | Owner portal |
|---|---|
| <img src="docs/screenshots/customer-home.png" width="260"> <img src="docs/screenshots/customer-scan.png" width="260"> | <img src="docs/screenshots/owner-dashboard.png" width="420"><br><img src="docs/screenshots/owner-vouchers.png" width="420"> |

## How the brief is addressed

| Requirement | How this app does it |
|---|---|
| **How a customer proves they bought a product** | A random, unguessable 16-character code is printed as a QR sticker **inside** each box. Only the buyer can see it. Scanning it proves they have the box. |
| **How fraud and code reuse are prevented** | Each code can be redeemed **once in total**. A database row lock stops two people claiming the same code at the same moment (tested with 10 parallel requests). Customers get at most 10 attempts per minute. Every attempt is logged with its IP address. The owner can block customers and cancel stolen batches. Vouchers can be used only once and expire. |
| **How the owner views, manages and monitors rewards** | The owner portal has a dashboard (codes printed and redeemed, points issued, discount given, scans per day, per-product progress), products, QR batches with a printable PDF, voucher check and apply at billing, a customer list with failed-scan warnings, a full scan log and settings for the points value. |

## Features

**Customer app** (`customer-app/`, port 3000)
- Sign up or sign in (name, email, optional mobile number, password), and view or edit your profile.
- Scan a product with the in-app camera, upload a photo of the QR, or type the code printed under it. The QR is also a link, so a phone's normal camera app works too.
- Home screen showing points balance, rupee value, active vouchers and recent activity.
- **Rewards:** convert points into a discount voucher such as `RWD-7KQ2-M9XA` (1000 points = ₹20 by default) and show it at the next purchase.
- Full points history.

**Owner portal** (`owner-app/`, port 4000)
- Products: add products and set points per box (default 100).
- QR codes: generate up to 5,000 unique codes per batch, download an **A4 PDF of stickers** (20 per page), view codes and cancel the unused codes in a batch.
- Discount vouchers: look up a customer's code at billing and **mark it used** with an invoice number, or cancel it (the points are refunded).
- Customers: list of customers, highlighting anyone with 5 or more failed scans in 24 hours, with block and unblock.
- Scan activity: every scan attempt, successful or failed, with its IP address.
- Settings: points value (e.g. 1000 points = ₹20), minimum voucher amount, how many days vouchers stay valid, and default points.

## Tech stack

| Layer | Choice |
|-------|--------|
| Backend | Node.js 18+, Express 5 (two separate servers) |
| Database | MySQL 8 (also works on MariaDB 10.6+) |
| Auth | bcrypt password hashing, JWT tokens, separate customer and owner logins |
| QR / PDF | `qrcode`, `pdfkit`; `html5-qrcode` for in-browser scanning |
| Security | `helmet`, `express-rate-limit`, parameterised SQL, output escaping |
| Frontend | Plain HTML, CSS and JavaScript with no build step |
| Tests | Node's built-in test runner and `supertest` |

Reasons for each choice, the data model and diagrams are in [ARCHITECTURE.md](ARCHITECTURE.md).

## Project structure

```
customer-app/   server.js, app.js, routes/customer.js, public/ (customer pages)
owner-app/      server.js, app.js, routes/admin.js,    public/ (owner pages)
shared/         db.js, env.js, create-app.js, auth-routes.js, lib/, middleware/, scripts/
db/schema.sql   all tables + default settings
tests/          unit + API tests
docs/           screenshots
```

## Setup and run (local)

**Prerequisites:** Node.js 18+, MySQL 8 running locally, and Git.

```bash
git clone https://github.com/pandyapradan34-code/Loyalty-rewards-System.git
cd Loyalty-rewards-System
npm install                 # once, in the project root (both apps use it)

cp .env.example .env        # Windows: copy .env.example .env
# edit .env -> DB_PASSWORD, JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD

npm run db:init             # creates the database and all tables
npm run seed:admin          # creates the owner account from .env
npm run seed:demo           # optional: demo products, QR codes, customers, vouchers
```

Start the two apps in **two separate terminals**:

```bash
# Terminal 1 - customer app
cd customer-app
npm start                   # http://localhost:3000   (npm run dev = auto-restart on changes)

# Terminal 2 - owner portal
cd owner-app
npm start                   # http://localhost:4000
```

From the project root you can also run `npm run customer` and `npm run owner`.

| Login | Where | Credentials |
|---|---|---|
| Owner | http://localhost:4000/login | `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `.env` |
| Demo customer | http://localhost:3000/login | `ravi.patel@example.com` / `demo1234` (after `npm run seed:demo`) |
| New customer | http://localhost:3000/signup | create your own |

### Try the full flow
1. **Owner:** go to **Products**, add a product. Then go to **QR codes**, generate 20 codes and download the **PDF**.
2. **Customer:** go to **Scan**. Use the camera, upload a photo of a QR from the PDF, or paste a code from **QR codes → View codes** in the owner portal. You get +100 points.
3. Scan the same code again. You should see "This code has already been used".
4. **Customer:** go to **Rewards** and convert 1000 points. You get a voucher `RWD-XXXX-XXXX` worth ₹20.
5. **Owner:** go to **Discount vouchers**, enter the code, click **Check**, then **Mark used** with an invoice number. The customer now sees the voucher as USED.

### Scanning with a real phone (same Wi-Fi)
The QR codes made by the owner app contain `CUSTOMER_APP_URL/redeem?code=…`. A phone can't open `localhost`.
Set `CUSTOMER_APP_URL` in `.env` to your laptop's Wi-Fi IP, for example `http://192.168.1.5:3000` (find it with `ipconfig`).
Restart the apps and generate a **new** batch.

Browsers only allow the in-app camera on `https` or `localhost`. Over plain `http` on a phone, use the phone's
camera app (the QR is a link) or the **Photo** button instead.

### Troubleshooting
| Problem | Fix |
|---|---|
| `Access denied for user` | Wrong `DB_PASSWORD` in `.env` |
| `ECONNREFUSED 127.0.0.1:3306` | MySQL is not running. Start the MySQL80 service. |
| `Unknown column ...` after updating | The database has old tables. Run `DROP DATABASE loyalty_rewards;`, then `npm run db:init` and `npm run seed:admin`. |
| `Cannot GET /` | An old server is still running. Stop it (Ctrl+C or `taskkill /F /IM node.exe`) and start the app from its folder. |

## Tests

```bash
npm test
```

There are 22 automated tests:
- **Unit tests:** code generation, money conversion and validation.
- **API tests:** these run on **both** apps against a separate database, `<DB_NAME>_test`, which is created automatically. They cover one-time redemption, 10 parallel scans of one code, rate limiting, the voucher life cycle, separation of the two portals, and more.

The manual test plan and its results are in [TEST_PLAN.md](TEST_PLAN.md).

## Project documents
| File | Contents |
|---|---|
| [ASSUMPTIONS.md](ASSUMPTIONS.md) | Every gap in the brief, the option chosen, and why |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Stack choice with reasons, data model, diagrams |
| [AI_LOG.md](AI_LOG.md) | Key AI prompts, and the cases where the AI was wrong and how they were fixed |
| [TEST_PLAN.md](TEST_PLAN.md) | Automated test list and manual test plan with results |
| [.env.example](.env.example) | All settings with placeholder values (no secrets) |

## Deployed link
Not deployed. The project runs locally using the steps above.
