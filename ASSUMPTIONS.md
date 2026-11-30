# Assumptions

The brief leaves many details open. This file lists each gap I had to fill, the option I chose, and why.

## 1. Proof of purchase

| # | Assumption | Why |
|---|-----------|-----|
| A1 | The QR sticker is placed **inside** the box (or under a scratch-off/peel layer). Only someone who bought and opened the box can see it. | A code visible on the outside could be scanned by anyone in the shop. Where the sticker goes is the factory's job; the app relies on it. |
| A2 | Having the code counts as proof of purchase. Customers don't upload a bill or receipt. | Checking receipts needs manual review or OCR and slows customers down. A secret one-time code is simple and good enough for a loyalty scheme. |
| A3 | Each code is 16 random characters from a 31-letter alphabet that leaves out 0/O and 1/I/L. Codes come from a cryptographically secure random generator. | That gives about 7×10²³ possible codes, so guessing one is practically impossible. Leaving out look-alike characters makes manual typing easy. |
| A4 | The QR contains a link (`CUSTOMER_APP_URL/redeem?code=…`), and the code is also printed as text under it. | Any phone camera can open the link without installing an app. If scanning fails, the customer can type the code. |
| A5 | Customers can also scan inside the app, with the camera or by uploading a photo. | Gives customers several ways to scan. The in-app camera needs https or localhost, so photo upload and manual entry are fallbacks. |

## 2. Fraud and code reuse

| # | Assumption | Why |
|---|-----------|-----|
| A6 | A code can be redeemed **once in total**, not once per customer. | One code stands for one physical box. |
| A7 | Redemption runs in a database transaction with a row lock (`SELECT … FOR UPDATE`). | If two people scan the same code at the same moment, only one gets the points. This is checked by a test with 10 parallel requests. |
| A8 | Each customer gets at most **10 redeem attempts per minute**, and login/sign-up is limited to 20 attempts per 15 minutes per IP. | Stops brute-force guessing of codes and passwords. |
| A9 | Every scan attempt, successful or failed, is logged with the customer and IP address. | Gives the owner evidence to investigate. |
| A10 | A customer with **5 or more failed scans in 24 hours** is highlighted for the owner, who decides whether to block them. Nothing is blocked automatically. | Automatic blocking could punish honest customers who mistype a code. |
| A11 | The owner can cancel ("void") all unused codes in a batch. | If a roll of stickers is lost or stolen, those codes can be stopped. |
| A12 | QR codes do not expire. | Expiry isn't mentioned in the brief, and products can sit on shelves for months. It would be easy to add later. |

## 3. Points and rewards

| # | Assumption | Why |
|---|-----------|-----|
| A13 | Points per box are set per product, with a default of **100**. | More expensive products can give more points. |
| A14 | The owner sets the value as "X points = ₹Y". The default is **1000 points = ₹20**. | Matches the client's example, and the owner can change it at any time. |
| A15 | Points are converted into a **discount voucher for the next purchase**, not paid out as cash. | The aim is customer loyalty: a discount brings the customer back to buy again. It also needs no payment gateway or bank KYC. |
| A16 | The minimum voucher is **₹20**, and vouchers are valid for **90 days**. The owner can change both. | Avoids tiny vouchers, and the expiry stops old liabilities piling up. |
| A17 | Voucher codes look like `RWD-XXXX-XXXX` and can be used **once**, on one bill. | Simple to read out at a shop counter or type into an order. |
| A18 | The owner or billing staff check the voucher in the owner portal and mark it used with the invoice/order number. Vouchers aren't integrated with a billing or e-commerce system. | Works for shop counters and phone orders without building a billing integration. |
| A19 | Points are deducted when the voucher is **created**. If the owner cancels an unused voucher, the points are refunded. | The same points can't be spent twice, and nobody loses points through a mistake. |
| A20 | Money is stored as whole **paise**, and conversion rounds **down**. | Avoids floating-point errors, and the factory never gives more discount than the rate allows. |
| A21 | Changing the points value affects **new** vouchers only, because each voucher stores the rate it was made at. Changing a product's points affects **new** batches only. | Already printed stickers and existing vouchers keep the value that was promised. |

## 4. Users, access and apps

| # | Assumption | Why |
|---|-----------|-----|
| A22 | The customer app and the owner portal are **two separate apps**, in separate folders, on separate ports, each with its own login. The owner APIs aren't loaded in the customer app at all. | Keeps the two sides clearly apart. A customer can't reach owner functions even by guessing URLs. |
| A23 | There is one owner account, created by a script from `.env`. Nobody can sign up as owner. | Stops anyone making themselves an owner through the sign-up form. |
| A24 | Customers sign up with email and password. A mobile number is optional, and there's no Google or OTP login. | Simplest to build and demo, with no external accounts needed. |
| A25 | One account per email, with no email verification. | Out of scope for this assignment. Listed under future work. |
| A26 | Both apps are web apps, not native mobile apps. The customer app is designed mobile-first. | Works in any phone browser and on the owner's laptop, with nothing to install. |
| A27 | Both apps share one MySQL database. | The owner must see exactly what customers do, in real time. |

## Future work (not built)
- Email or OTP verification
- QR code expiry dates
- Applying vouchers automatically through a billing or e-commerce integration
- A rewards catalogue (gifts as well as discounts)
- A daily earning cap per customer
- Hosting online with https
