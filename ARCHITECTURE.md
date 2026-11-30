# Architecture

## 1. Stack choice and reasons

| Choice | Why I chose it | Alternatives considered |
|--------|----------------|-------------------------|
| **Node.js + Express 5** | One language (JavaScript) for frontend and backend. Good libraries for QR codes and PDFs. Express 5 passes errors from async routes to the error handler automatically. | Django / FastAPI: also good, but it would mean a second language. |
| **MySQL** | The data is relational (customers → points → vouchers, products → batches → codes). One-time redemption needs **transactions and row locks**, and a `UNIQUE` index makes duplicate codes impossible. MySQL was already installed. | MongoDB: weaker multi-table transactions for this case. |
| **Two separate Express apps** (`customer-app`, `owner-app`) plus `shared/` | Keeps the customer and owner sides clearly apart. Each has its own pages, API, login and port, and the owner API doesn't exist in the customer app. Shared code isn't duplicated. | One app with role checks only: simpler, but a customer could still reach owner endpoints. |
| **Plain HTML/CSS/JS** | No build step, so every line is easy to explain. Each app serves its own pages, so the browser only calls its own server and no CORS setup is needed. | React/Vue: more tooling than this assignment needs. |
| **JWT + bcrypt** | Stateless login. Passwords are never stored in plain text. Each portal's login only accepts its own role. | Server sessions: these need a session store. |
| **qrcode + pdfkit + html5-qrcode** | The server generates QR images and a print-ready sticker sheet. The browser scans with the camera or a photo. | |
| **helmet + express-rate-limit** | Secure HTTP headers (including a Content-Security-Policy, so no inline scripts) and brute-force protection with very little code. | |

## 2. System overview

```mermaid
flowchart LR
  P[Customer phone] -->|http :3000| CA
  O[Factory owner] -->|http :4000| OA
  subgraph CA[customer-app]
    C1[Pages: login, home, scan, rewards, history, profile]
    C2[API: /api/auth/customer, /api/customer]
  end
  subgraph OA[owner-app]
    O1[Pages: dashboard, products, QR codes, vouchers, customers, activity, settings]
    O2[API: /api/auth/admin, /api/admin]
  end
  C1 --> C2
  O1 --> O2
  C2 --> DB[(MySQL: loyalty_rewards)]
  O2 --> DB
  SH[shared/: db pool, rewards logic, JWT auth, login routes] -.used by.-> C2
  SH -.used by.-> O2
  O2 -->|PDF of QR stickers| PR[Printed inside boxes]
  PR -->|QR link: CUSTOMER_APP_URL/redeem?code=...| P
```

## 3. Redeem flow (proof of purchase and fraud prevention)

```mermaid
sequenceDiagram
  participant P as Customer phone
  participant API as customer-app API
  participant DB as MySQL
  P->>API: POST /api/customer/redeem {code} + JWT
  API->>API: logged in? not blocked? rate limit 10/min? code format valid?
  API->>DB: BEGIN; SELECT ... FROM qr_codes WHERE code=? FOR UPDATE
  alt status ACTIVE
    API->>DB: mark REDEEMED, add points, insert ledger row (EARN)
    API->>DB: COMMIT
  else REDEEMED / VOID / not found
    API->>DB: ROLLBACK
  end
  API->>DB: release connection, then INSERT scan_attempts (result, ip)
  API-->>P: 200 "+100 points" / 409 already used / 410 cancelled / 404 invalid
```

If a second request comes in for the same code, it waits on the row lock, then sees `REDEEMED`. So only one customer can ever get the points. The database connection is released **before** the attempt is logged; see AI_LOG #4 for why.

## 4. Discount voucher life cycle

```mermaid
stateDiagram-v2
  [*] --> ACTIVE: customer converts points (points deducted)
  ACTIVE --> USED: owner checks code at billing and enters invoice number
  ACTIVE --> CANCELLED: owner cancels (points refunded)
  ACTIVE --> EXPIRED: validity period passes
  USED --> [*]
  CANCELLED --> [*]
  EXPIRED --> [*]
```

Marking a voucher used is a single `UPDATE ... WHERE status='ACTIVE' AND expires_at >= NOW()`, so a voucher can't be used twice.

## 5. Data model

```mermaid
erDiagram
  users ||--o{ point_transactions : has
  users ||--o{ vouchers : converts
  users ||--o{ scan_attempts : makes
  users |o--o{ qr_codes : redeemed_by
  products ||--o{ qr_batches : printed_in
  products ||--o{ qr_codes : for
  qr_batches ||--o{ qr_codes : contains

  users {
    int id PK
    string name
    string email UK
    string phone
    string password_hash
    enum role "customer | admin"
    int points "current balance"
    bool is_blocked
  }
  products {
    int id PK
    string name
    string sku UK
    int points "per box"
    bool is_active
  }
  qr_batches {
    int id PK
    int product_id FK
    int quantity
    int points_each
    string note
    int created_by FK
  }
  qr_codes {
    int id PK
    string code UK "16 random chars"
    int batch_id FK
    int product_id FK
    int points
    enum status "ACTIVE | REDEEMED | VOID"
    int redeemed_by FK
    datetime redeemed_at
  }
  point_transactions {
    int id PK
    int user_id FK
    enum type "EARN | CONVERT | REFUND"
    int points "+ added / - removed"
    int qr_code_id
    int voucher_id
  }
  vouchers {
    int id PK
    string code UK "RWD-XXXX-XXXX"
    int user_id FK
    int points
    int amount_paise
    int rate_points
    int rate_paise
    enum status "ACTIVE | USED | CANCELLED"
    datetime expires_at
    string order_ref
  }
  scan_attempts {
    int id PK
    int user_id
    string code
    enum result "SUCCESS | ALREADY_USED | INVALID | VOID | BLOCKED"
    string ip
  }
  settings {
    string name PK
    string value
  }
```

**Design notes**
- `qr_codes.code` and `vouchers.code` have `UNIQUE` indexes. A code's status only ever moves forward (`ACTIVE → REDEEMED` or `ACTIVE → VOID`), never back.
- `users.points` is the current balance for fast reads. `point_transactions` is the full ledger, so every point can be traced to a box or a voucher.
- Money is stored as whole **paise**, and each voucher stores the rate it was made at.
- `settings` holds `conversion_points`, `conversion_paise`, `min_convert_paise`, `voucher_valid_days` and `default_product_points`.
- The full SQL is in [`db/schema.sql`](db/schema.sql).

## 6. Security summary

| Threat | Protection |
|---|---|
| Guessing QR codes | 16-character random codes (~7×10²³ possibilities); 10 attempts per minute per customer; every attempt logged |
| Same code used twice, or two people at once | Row lock in a transaction, plus a status check |
| Spending points twice (double-click) | `UPDATE users SET points = points - ? WHERE points >= ?` in one statement |
| Customer reaching owner functions | The owner API is only mounted in `owner-app`. Each login endpoint only accepts its own role, and the JWT role is checked on every request. |
| Password guessing | bcrypt hashes; 20 login attempts per 15 minutes per IP; the same error message for a wrong email or a wrong password |
| SQL injection / XSS | Parameterised queries everywhere; all output escaped; Content-Security-Policy via helmet |
| Secrets in Git | `.env` is in `.gitignore`; only `.env.example` with placeholders is committed |

## 7. Folder structure

```
db/schema.sql                    tables + default settings
shared/env.js                    loads the root .env from any folder
shared/db.js                     MySQL connection pool
shared/create-app.js             common Express setup (helmet, JSON, error handler)
shared/auth-routes.js            login/sign-up routes for a given role
shared/middleware/auth.js        JWT + role checks
shared/lib/rewards.js            code generation, money conversion (pure, unit tested)
shared/lib/settings.js           read/update owner settings
shared/scripts/                  init-db, seed-admin, seed-demo

customer-app/server.js           starts the customer app (port 3000)
customer-app/app.js              customer API + pages
customer-app/routes/customer.js  redeem, summary, profile, convert to voucher
customer-app/public/             pages, js/, assets/ (css + helpers)

owner-app/server.js              starts the owner portal (port 4000)
owner-app/app.js                 owner API + pages
owner-app/routes/admin.js        stats, products, batches + PDF, vouchers, customers, scan log, settings
owner-app/public/                pages, js/, assets/

tests/                           unit tests + API tests for both apps
```
