# Architecture

## Stack choice and reasons

| Choice | Reason |
|--------|--------|
| **Node.js + Express** | One language (JavaScript) for frontend and backend; huge ecosystem for QR and PDF; simple to run locally. |
| **MySQL** | The data is relational (users → points → withdrawals, products → batches → codes). We need **transactions and row locks** for one-time redemption, and a `UNIQUE` index guarantees no duplicate codes. |
| **Plain HTML/CSS/JS frontend** | No build step; easy to explain every line; served by the same Express server so there is no CORS setup. |
| **JWT + bcrypt** | Stateless login that works for both customers and the owner; passwords are never stored in plain text. |
| **qrcode + pdfkit** | Generate QR images and a print-ready A4 sticker sheet on the server. |
| **helmet + express-rate-limit** | Secure HTTP headers and brute-force protection with very little code. |

## System overview

```mermaid
flowchart LR
  subgraph Customer phone
    C1[Phone camera scans QR on box] --> C2[redeem.html?code=...]
    C3[dashboard.html]
  end
  subgraph Owner laptop
    A1[admin.html]
  end
  C2 -->|POST /api/customer/redeem| S[Express API]
  C3 -->|summary / withdraw| S
  A1 -->|/api/admin/*| S
  S --> DB[(MySQL)]
  S -->|PDF of QR stickers| A1
  A1 -. pays via own UPI app .-> U[Customer UPI]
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

## Withdrawal flow

```mermaid
stateDiagram-v2
  [*] --> PENDING: customer requests\n(points deducted immediately)
  PENDING --> PAID: owner pays via UPI,\nenters reference
  PENDING --> REJECTED: owner rejects\n(points refunded)
```

## Data model

```mermaid
erDiagram
  users ||--o{ point_transactions : has
  users ||--o{ withdrawals : requests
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
    int withdrawal_id
  }
  withdrawals {
    int id PK
    int user_id FK
    int points
    int amount_paise
    int rate_points
    int rate_paise
    string upi_id
    enum status
    string payment_ref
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
- `users.points` is a cached balance; `point_transactions` is the full ledger (EARN, WITHDRAW, REFUND),
  so every point can be traced to a box or a withdrawal.
- Money is stored as integer **paise**. `withdrawals` keeps the rate used at request time.
- `settings` holds `conversion_points`, `conversion_paise`, `min_withdraw_paise`, `default_product_points`.

## Folder structure

```
db/schema.sql            tables + default settings
src/app.js               Express app (routes, security, error handler)
src/server.js            starts the server
src/db.js                MySQL connection pool
src/lib/rewards.js       code generation, money conversion, validation (pure, unit tested)
src/lib/settings.js      read/update owner settings
src/middleware/auth.js   JWT + role checks
src/routes/auth.js       register, login, me
src/routes/customer.js   redeem, summary, withdraw
src/routes/admin.js      stats, products, batches, PDF, withdrawals, customers, scan log, settings
src/scripts/             init-db, seed-admin
public/                  HTML pages + JS + CSS
tests/                   unit + API tests
```
