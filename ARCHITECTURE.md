# Architecture

## Stack choice and reasons

| Choice | Reason |
|--------|--------|
| **Node.js + Express** | One language (JavaScript) for frontend and backend; huge ecosystem for QR and PDF; simple to run locally. |
| **MySQL** | The data is relational (users → points → vouchers, products → batches → codes). We need **transactions and row locks** for one-time redemption, and a `UNIQUE` index guarantees no duplicate codes. |
| **Plain HTML/CSS/JS frontend** | No build step; easy to explain every line; served by the same Express server so there is no CORS setup. |
| **JWT + bcrypt** | Stateless login that works for both customers and the owner; passwords are never stored in plain text. |
| **qrcode + pdfkit** | Generate QR images and a print-ready A4 sticker sheet on the server. |
| **helmet + express-rate-limit** | Secure HTTP headers and brute-force protection with very little code. |

## System overview

```mermaid
flowchart LR
  subgraph CA[customer-app :3000]
    C1[Pages: home, scan, rewards, history, profile]
    C2[API: /api/customer, /api/auth/customer]
  end
  subgraph OA[owner-app :4000]
    O1[Pages: dashboard, products, QR codes, vouchers, customers, settings]
    O2[API: /api/admin, /api/auth/admin]
  end
  P[Customer phone] --> C1
  C1 --> C2
  O[Factory owner] --> O1
  O1 --> O2
  C2 --> DB[(MySQL)]
  O2 --> DB
  O2 -->|PDF of QR stickers linking to customer-app| O
  SH[shared/: db, rewards logic, auth] -.-> C2
  SH -.-> O2
```

## Redeem flow (fraud protection)

```mermaid
sequenceDiagram
  participant P as Customer phone
  participant API as Express API
  participant DB as MySQL
  P->>API: POST /redeem {code} + JWT
  API->>API: logged in? not blocked? rate limit (10/min)? format valid?
  API->>DB: BEGIN; SELECT ... FROM qr_codes WHERE code=? FOR UPDATE
  alt code ACTIVE
    API->>DB: mark REDEEMED, add points, insert ledger row
    API->>DB: COMMIT
    API-->>P: 200 "You earned 100 points"
  else REDEEMED / VOID / not found
    API->>DB: ROLLBACK
    API-->>P: 409 / 410 / 404
  end
  API->>DB: INSERT scan_attempts (result, ip)
```

A second request for the same code waits on the row lock and then sees `REDEEMED`, so only one
customer can ever get the points (verified by an automated test with 10 parallel requests).

## Discount voucher flow

```mermaid
stateDiagram-v2
  [*] --> ACTIVE: customer converts points\n(points deducted immediately)
  ACTIVE --> USED: owner checks code at billing,\nenters invoice number
  ACTIVE --> CANCELLED: owner cancels\n(points refunded)
  ACTIVE --> EXPIRED: validity days pass
```

## Two separate apps

| | customer-app | owner-app |
|--|--|--|
| Port | 3000 (`CUSTOMER_PORT`) | 4000 (`OWNER_PORT`) |
| APIs | `/api/auth/customer/*`, `/api/customer/*` | `/api/auth/admin/*`, `/api/admin/*` |
| Pages | `customer-app/public/` | `owner-app/public/` |

Both import `shared/` (DB pool, reward logic, JWT middleware, login-route factory, Express setup) and use
the same MySQL database and `.env`. Each login endpoint only accepts its own role, and the owner APIs
are not mounted in the customer app at all (an automated test checks they return 404 there). The owner
app prints QR codes that link to the customer app (`CUSTOMER_APP_URL/redeem?code=…`).

## Data model

```mermaid
erDiagram
  users ||--o{ point_transactions : has
  users ||--o{ vouchers : converts
  users ||--o{ scan_attempts : makes
  products ||--o{ qr_batches : printed_in
  qr_batches ||--o{ qr_codes : contains
  products ||--o{ qr_codes : for
  users |o--o{ qr_codes : redeemed_by

  users {
    int id PK
    string email UK
    string password_hash
    enum role
    int points
    bool is_blocked
  }
  products {
    int id PK
    string name
    string sku UK
    int points
    bool is_active
  }
  qr_batches {
    int id PK
    int product_id FK
    int quantity
    int points_each
    int created_by FK
  }
  qr_codes {
    int id PK
    string code UK
    int batch_id FK
    int points
    enum status
    int redeemed_by FK
    datetime redeemed_at
  }
  point_transactions {
    int id PK
    int user_id FK
    enum type
    int points
    int qr_code_id
    int voucher_id
  }
  vouchers {
    int id PK
    string code UK
    int user_id FK
    int points
    int amount_paise
    int rate_points
    int rate_paise
    enum status
    datetime expires_at
    string order_ref
  }
  scan_attempts {
    int id PK
    int user_id
    string code
    enum result
    string ip
  }
  settings {
    string name PK
    string value
  }
```

Key points:
- `qr_codes.code` is `UNIQUE`; `status` is `ACTIVE → REDEEMED` or `ACTIVE → VOID`, never back.
- `users.points` is a cached balance; `point_transactions` is the full ledger (EARN, CONVERT, REFUND),
  so every point can be traced to a box or a voucher.
- Money is stored as integer **paise**. `vouchers` keeps the rate used at conversion time.
- `settings` holds `conversion_points`, `conversion_paise`, `min_convert_paise`, `voucher_valid_days`, `default_product_points`.

## Folder structure

```
db/schema.sql                 tables + default settings
shared/env.js                 loads the root .env (works from any folder)
shared/db.js                  MySQL connection pool
shared/create-app.js          common Express setup (helmet, JSON, error handler)
shared/auth-routes.js         register/login routes for a given role
shared/middleware/auth.js     JWT + role checks
shared/lib/rewards.js         code generation, money conversion (pure, unit tested)
shared/lib/settings.js        read/update owner settings
shared/scripts/               init-db, seed-admin

customer-app/server.js        starts the customer app (port 3000)
customer-app/app.js           customer routes + pages
customer-app/routes/customer.js  redeem, summary, profile, convert to voucher
customer-app/public/          customer pages, js/, assets/ (css + helpers)

owner-app/server.js           starts the owner portal (port 4000)
owner-app/app.js              owner routes + pages
owner-app/routes/admin.js     stats, products, batches, PDF, vouchers, customers, scan log, settings
owner-app/public/             owner pages, js/, assets/

tests/                        unit + API tests (test both apps)
```
