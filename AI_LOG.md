# AI Log

Tool used: **Claude** (Anthropic). Below are the key prompts/interactions, including cases where
the AI was wrong, how I noticed, and how it was fixed.

---

### 1. Understanding the brief and planning the workflow
**Prompt:** Shared the assignment PDF and described the two sides: customer scans a unique QR on each
product, collects points, converts points to money; server side manages one-time QR codes and sets a
rate such as 1000 points = ₹20. Asked to build it step by step and give GitHub commands.
**Result:** AI proposed Node.js + Express + MySQL, one-time random codes with a database row lock,
UPI withdrawals approved by the owner, and the list of required docs.
**My decision:** Kept MySQL (already installed, and I needed transactions). Chose UPI-only payouts with
manual approval instead of a payment gateway (see ASSUMPTIONS A16).

### 2. Design decisions I set for the AI
**Prompt:** Customers log in with email + password (no Google), 100 points per scan by default,
minimum withdrawal ₹50, owner gets a printable PDF of QR codes, rate must be editable by the owner.
**Result:** AI built `settings` table + admin Settings tab; rate stored as "X points = Y paise".

### 3. ❌ AI mistake – database deadlock when many people scan at once
**What happened:** The first version of the redeem route kept its transaction connection open and then
called `pool.query()` (to log the attempt and read the balance) before releasing it.
**How I noticed:** The automated test "10 simultaneous redeems of the same code → only 1 succeeds"
**hung forever** instead of passing or failing. With a pool of 10 connections and 10 parallel
requests, every request held one connection and waited for a second one that never became free.
**Fix:** Restructured the route: finish the transaction, `release()` the connection, *then* log the
attempt and read the balance. The test now passes in under 1 second. (See comment in
`src/routes/customer.js`.)
**Lesson:** Code that looks correct for one user can break under load – concurrency must be tested.

### 4. ❌ AI mistake – test command did not work on my Node version
**What happened:** AI set `"test": "node --test tests/"` in `package.json`.
**How I noticed:** `npm test` failed with `Cannot find module '.../tests'` – Node 22 treats a folder
argument as a file, not a test directory.
**Fix:** Changed to a glob: `node --test --test-concurrency=1 "tests/*.test.js"`.

### 5. ❌ AI mistake – wrong test data hid the real result
**What happened:** In the withdrawal test the AI used the UPI ID `x@okaxis`. The test expected the
"minimum withdrawal" error but got `400` for a different reason.
**How I noticed:** Made the test check the error **message**, not just the status code; it showed
"Enter a valid UPI ID" (the validator requires at least 2 characters before `@`).
**Fix:** Used `test@okaxis`. Also kept the stricter assertion (checking the message), because a status
code alone can pass for the wrong reason.

### 6. Fraud prevention review
**Prompt:** Asked how someone could cheat: guessing codes, sharing a photo of a code, double-clicking
withdraw, signing up as admin.
**Result / changes:** 16-char random codes from a secure RNG, rate limit 10 attempts/min, scan log
with IP, single-statement balance check `UPDATE … WHERE points >= ?` for withdrawals, admin role only
via seed script, "cancel unused codes" per batch.

### 7. Printable QR sheet
**Prompt:** Owner needs to print codes to stick on boxes.
**Result:** `/api/admin/batches/:id/pdf` – A4 sheet, 20 stickers per page with QR, product name,
points and the code text for manual entry. I opened the generated PDF to check the layout, and scanned a QR to
confirm it opens the redeem link.

---
<!-- Add your own entries below as you keep working (e.g. anything you changed after testing on your laptop). -->
