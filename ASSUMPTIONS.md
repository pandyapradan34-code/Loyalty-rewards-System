# Assumptions

The brief leaves many details open. Each gap below is filled with a choice and the reason for it.

## Proof of purchase
| # | Assumption | Why |
|---|-----------|-----|
| A1 | A QR sticker is placed **inside** the box (or under a scratch/peel layer), so only the buyer can see it. | If the code were visible on the shelf, anyone in the shop could scan it. Physical placement is the factory's job; the app assumes it. |
| A2 | Owning the code = proof of purchase. No bill/receipt upload. | Receipt checking needs manual review or OCR and slows customers down. A secret one-time code is simple and good enough for a loyalty scheme. |
| A3 | Each code is a 16-character random string from a 31-letter alphabet (no 0/O/1/I/L). | ~7×10²³ possible codes, so guessing is practically impossible; no confusing characters when typing by hand. |
| A4 | The QR contains a link (`CUSTOMER_APP_URL/redeem?code=…`) so any phone camera can scan it without installing an app. The code is also printed as text for manual entry. | Customers should not need a special scanner app. |

## Fraud and reuse
| # | Assumption | Why |
|---|-----------|-----|
| A5 | A code can be redeemed **once in total** (not once per customer). | It represents one physical box. |
| A6 | Redemption uses a database transaction with a row lock (`SELECT … FOR UPDATE`). | Two people scanning the same code at the same moment must not both get points. Tested with 10 parallel requests. |
| A7 | Max 10 redeem attempts per customer per minute; every attempt (success or fail) is logged with IP. | Stops brute-force guessing and gives the owner evidence. |
| A8 | Customers with ≥5 failed scans in 24h are highlighted; the owner decides to block them (no auto-block). | Automatic blocking could punish honest customers who mistype. |
| A9 | The owner can cancel ("void") all unused codes in a batch. | If a roll of stickers is stolen or leaked, those codes can be killed. |
| A10 | Codes do not expire. | Not mentioned in the brief; products may sit on shelves for months. Easy to add later. |

## Points and money
| # | Assumption | Why |
|---|-----------|-----|
| A11 | Points per box are set per product, default **100**. | Expensive products can give more points. |
| A12 | The owner sets the rate as "X points = ₹Y". Default **1000 points = ₹20**, minimum voucher **₹20**. | Matches the client's example; editable any time. |
| A13 | Money is stored in **paise** (integers); conversion rounds **down**. | Avoids floating-point errors; the factory never pays more than the rate. |
| A14 | Changing the rate affects only **new** vouchers; each voucher stores the rate used. | Fair to customers who already converted points. |
| A15 | Changing a product's points affects only **new** batches; printed codes keep their value. | The printed sticker says "earn 100 pts" – it must stay true. |
| A16 | Points are converted into a **discount voucher** for the next purchase, not paid out as cash. | Client wants loyalty: a discount brings the customer back to buy again, and no payment gateway/KYC is needed. |
| A17 | Points are deducted when the voucher is **created**; the owner can cancel an unused voucher and the points are refunded. | Points cannot be spent twice. |
| A18 | A voucher has a random code `RWD-XXXX-XXXX`, is valid **90 days** (owner-editable) and can be used **once**, on one bill. The owner (or billing staff) checks the code in the owner portal and marks it used with the invoice number. | Works for shop counters and phone/online orders without integrating a billing system. |

## Users and access
| # | Assumption | Why |
|---|-----------|-----|
| A19 | Customers sign in with email + password (no Google/OTP); mobile number is optional on the profile. | Simplest to build and demo; no external accounts needed. |
| A20 | There is a single owner account, created by a script from `.env`. The customer app and owner portal are **separate apps with separate URLs and logins**; nobody can sign up as owner. | Clear separation of client and server sides; prevents privilege escalation. |
| A21 | One account per email; no email verification. | Out of scope for an assignment; noted as future work. |
| A22 | Both apps are web apps (customer app designed mobile-first), not native apps. | Works on any phone browser and on the owner's laptop. |

## Future work (not built)
Email/OTP verification, QR code expiry dates, integration with a billing/e-commerce system to apply
vouchers automatically, rewards catalogue, per-day earning caps, deployment with HTTPS.
