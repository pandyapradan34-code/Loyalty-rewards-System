-- Customer Loyalty Rewards System - database schema (MySQL 8 / MariaDB 10.6+)
-- All points are whole numbers. All money is stored in paise (1 rupee = 100 paise)
-- so we never do money maths with floating point numbers.

CREATE TABLE IF NOT EXISTS users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(255) NOT NULL UNIQUE,
  phone         VARCHAR(20) NULL,
  password_hash VARCHAR(255) NOT NULL,
  role          ENUM('customer','admin') NOT NULL DEFAULT 'customer',
  points        INT NOT NULL DEFAULT 0,
  is_blocked    TINYINT(1) NOT NULL DEFAULT 0,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_points_non_negative CHECK (points >= 0)
);

CREATE TABLE IF NOT EXISTS products (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  name       VARCHAR(150) NOT NULL,
  sku        VARCHAR(60)  NOT NULL UNIQUE,
  points     INT NOT NULL DEFAULT 100,
  is_active  TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- One batch = one print run of QR codes for one product
CREATE TABLE IF NOT EXISTS qr_batches (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  product_id  INT NOT NULL,
  quantity    INT NOT NULL,
  points_each INT NOT NULL,
  note        VARCHAR(255),
  created_by  INT NOT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (product_id) REFERENCES products(id),
  FOREIGN KEY (created_by) REFERENCES users(id)
);

-- One row per physical box. `code` is random and unguessable.
CREATE TABLE IF NOT EXISTS qr_codes (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  code        VARCHAR(32) NOT NULL UNIQUE,
  batch_id    INT NOT NULL,
  product_id  INT NOT NULL,
  points      INT NOT NULL,
  status      ENUM('ACTIVE','REDEEMED','VOID') NOT NULL DEFAULT 'ACTIVE',
  redeemed_by INT NULL,
  redeemed_at TIMESTAMP NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (batch_id) REFERENCES qr_batches(id),
  FOREIGN KEY (product_id) REFERENCES products(id),
  FOREIGN KEY (redeemed_by) REFERENCES users(id),
  INDEX idx_qr_status (status)
);

-- Ledger: every change to a customer's balance is recorded here
CREATE TABLE IF NOT EXISTS point_transactions (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  user_id     INT NOT NULL,
  type        ENUM('EARN','CONVERT','REFUND') NOT NULL,
  points      INT NOT NULL,           -- positive = added, negative = removed
  qr_code_id  INT NULL,
  voucher_id  INT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  INDEX idx_tx_user (user_id)
);

-- Points converted into a discount voucher for the customer's next purchase
CREATE TABLE IF NOT EXISTS vouchers (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  code          VARCHAR(20) NOT NULL UNIQUE,   -- e.g. RWD-7KQ2-M9XA
  user_id       INT NOT NULL,
  points        INT NOT NULL,
  amount_paise  INT NOT NULL,
  rate_points   INT NOT NULL,         -- rate snapshot at conversion time,
  rate_paise    INT NOT NULL,         -- e.g. 1000 points = 2000 paise
  status        ENUM('ACTIVE','USED','CANCELLED') NOT NULL DEFAULT 'ACTIVE',
  expires_at    TIMESTAMP NOT NULL,
  used_at       TIMESTAMP NULL,
  order_ref     VARCHAR(100) NULL,    -- invoice / order number it was used on
  note          VARCHAR(255) NULL,
  processed_by  INT NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (processed_by) REFERENCES users(id)
);

-- Every scan attempt, good or bad, for fraud monitoring
CREATE TABLE IF NOT EXISTS scan_attempts (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  user_id    INT NULL,
  code       VARCHAR(64) NOT NULL,
  result     ENUM('SUCCESS','ALREADY_USED','INVALID','VOID','BLOCKED') NOT NULL,
  ip         VARCHAR(64),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_attempt_user (user_id),
  INDEX idx_attempt_result (result)
);

-- Owner-editable settings (key/value)
CREATE TABLE IF NOT EXISTS settings (
  name  VARCHAR(50) PRIMARY KEY,
  value VARCHAR(100) NOT NULL
);

INSERT IGNORE INTO settings (name, value) VALUES
  ('conversion_points', '1000'),     -- 1000 points ...
  ('conversion_paise',  '2000'),     -- ... = Rs 20.00
  ('min_convert_paise', '2000'),     -- smallest voucher Rs 20
  ('voucher_valid_days', '90'),
  ('default_product_points', '100');
