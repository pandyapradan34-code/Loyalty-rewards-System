# AI Log

**AI tool used:** Claude (Anthropic), as a chat assistant that wrote code, ran tests and produced documents.
**How I worked:** I explained the requirements and made the design decisions. I ran every step on my own laptop
and sent the errors back. I rejected or corrected output that didn't match what I wanted.

Below are the 10 key interactions. Entries marked ❌ are cases where **the AI was wrong**. For each one I note
how it was noticed and how it was fixed.

---

### 1. Understanding the brief and planning the workflow
**My prompt:** I shared the assignment PDF and explained the two sides. The customer side scans a unique QR code on each product, redeems it, collects points and converts them to money. The server side manages QR codes so each one can only be scanned and redeemed once, and sets the rate, for example 1000 points = ₹20. I asked for a step-by-step build with GitHub commands.
**AI output:** It proposed Node.js + Express + MySQL, random one-time codes protected by a database row lock, and an owner dashboard. It also listed the required repository files.
**My decisions:** A web app, not a mobile app. MySQL, since it was already installed and I need transactions. Email + password login. 100 points per box by default. The rate is editable by the owner. A printable PDF of QR codes.

### 2. Fraud prevention review
**My prompt:** How could someone cheat? I listed guessing codes, sharing a photo of a code, double-clicking to spend points twice, and signing up as the owner.
**Result:** 16-character secure random codes; a 10 attempts/minute rate limit; a scan log with IP addresses; a single SQL statement for the balance check (`UPDATE … WHERE points >= ?`); the owner account created only by a script; "cancel unused codes" for each batch; block or unblock customers.

### 3. ❌ Database deadlock when many people scan at once
**What the AI did:** The first redeem route kept its transaction connection open and then asked the pool for a *second* connection, to log the attempt and read the balance.
**How it was noticed:** The automated test "10 simultaneous redeems of the same code → only 1 succeeds" **hung forever** instead of passing or failing. The pool has 10 connections. With 10 parallel requests, every request held one connection and waited for another that never became free.
**Fix:** The route now finishes the transaction and calls `release()` on the connection *before* doing any other database work. The test now passes in under 1 second. There's an explanatory comment in `customer-app/routes/customer.js`.
**Lesson:** Code that works for one user can break under load, so concurrency has to be tested.

### 4. ❌ Test command didn't work on Node 22
**What the AI did:** It set `"test": "node --test tests/"`.
**How it was noticed:** `npm test` failed with `Cannot find module '.../tests'`. Node 22 treats a folder argument as a file to run.
**Fix:** Changed it to a glob: `node --test --test-concurrency=1 "tests/*.test.js"`.

### 5. ❌ The AI misunderstood my requirements: one shared app, cash payouts and a basic UI
**What the AI did:** The first version had a single login page for everyone, a very basic UI, and paid points out as **cash to a UPI ID** after owner approval.
**How it was noticed:** I ran it and it didn't match what I'd asked for. The customer side and owner side must have **different pages and URLs**. After logging in, the customer should see their profile, scan QR codes and redeem points. On their **next purchase** they should convert points into a **discount**, not cash.
**Fix:** I told the AI exactly that and asked for a professional UI. It rebuilt the app:
- separate customer and owner logins, each rejecting the other role
- discount vouchers instead of UPI payouts: `RWD-XXXX-XXXX`, single use, marked used by the owner at billing, valid for 90 days
- a profile page
- an in-app QR scanner using the camera or a photo
- a new design: a mobile app layout for customers and a sidebar dashboard for the owner

I added tests to prove a customer can't log in to the owner portal.

### 6. ❌ The login rate limit broke the tests
**What happened:** After more tests were added, 4 of them failed with `429 Too Many Requests`.
**How it was noticed:** The test output showed `429 !== 201` when creating accounts.
**Cause:** The sign-up limit (20 per 15 minutes per IP) is right for real users, but the test suite creates more than 20 accounts from one IP.
**Fix:** The limit is now configurable (`AUTH_RATE_LIMIT`) and raised only inside the tests, so real use keeps the protection.

### 7. Splitting into two separately running apps, and ❌ broken paths
**My prompt:** Make a separate folder for customer and owner, and run both separately.
**Result:** Restructured into `customer-app/` (port 3000) and `owner-app/` (port 4000), with common code in `shared/`.
**What went wrong:** Moving the files broke two things. The tests still imported `src/...`, which failed with `Cannot find module '../src/lib/rewards'`. Also, `dotenv` looks for `.env` in the *current* folder, so starting an app from its own folder would not have found the root `.env`.
**Fix:** Updated the imports and added `shared/env.js`, which always loads the `.env` from the project root. Added a test that owner APIs return 404 on the customer app.

### 8. ❌ Errors after updating: old tables in the database
**What happened:** After updating to the new version on my laptop, `npm run seed:admin` failed with `Unknown column 'role'`. Later, sign-up showed "Something went wrong".
**How it was noticed:** I sent the error and a screenshot to the AI.
**Cause:** `npm run db:init` uses `CREATE TABLE IF NOT EXISTS`, so it **skipped** the old tables from the first version, which had no `role`/`phone` columns and no `vouchers` table. The AI changed the schema without warning me that existing databases had to be rebuilt.
**Fix:** Dropped the old database, then ran `db:init` and `seed:admin` again. I added this case to the Troubleshooting table in the README.

### 9. ❌ Dashboard chart showed scans on the wrong day
**What happened:** The "Scans – last 14 days" chart showed the same 10 scans on **two** days, the 29th and the 30th.
**How it was noticed:** It was visible on a screenshot of the dashboard after testing. All scans had been made on one day.
**Cause:** MySQL returned dates as JavaScript `Date` objects in UTC, and the browser compared them to local dates, so the match was off by one day in India (UTC+5:30).
**Fix:** The server now returns plain `YYYY-MM-DD` text (`DATE_FORMAT`), and the browser builds the same text for each day before comparing.

### 10. Demo data for the owner side
**My prompt:** Add product data and customer data on the owner side, and it must exist in the database.
**Result:** `npm run seed:demo` (`shared/scripts/seed-demo.js`) inserts real rows into MySQL: 5 products, 200 QR codes, 6 customers with scans spread over 10 days, one used and one active voucher, and one "suspicious" customer with 7 failed scans. It can be run more than once safely, because it skips data that already exists.
**Check:** I confirmed the rows in MySQL Workbench (`SELECT * FROM products;` etc.) and on every owner page.

---

## What I learned about working with AI
- It writes working code fast, but **only tests catch the hidden problems**: the deadlock, the rate limit and the date bug were all found by tests or by looking at the result, not by reading the code.
- It fills gaps with its own guesses. A cash payout and a single shared login were reasonable guesses, but they weren't what I wanted. I had to state my requirements clearly.
- When it changes the database schema, it doesn't always think about data that already exists on my machine.
