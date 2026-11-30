// Pure helper functions (no database) so they are easy to unit test.
const crypto = require('crypto');

// Unambiguous alphabet: no 0/O or 1/I/L, so codes are easy to type by hand.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 16; // 31^16 ~ 7 x 10^23 possibilities -> cannot be guessed

/** Generate one random, unguessable QR code value using a secure RNG. */
function generateCode(length = CODE_LENGTH) {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += ALPHABET[crypto.randomInt(ALPHABET.length)];
  }
  return out;
}

/** Normalise what a user typed or scanned: trim, uppercase, drop spaces/dashes. */
function normalizeCode(input) {
  return String(input || '').toUpperCase().replace(/[\s-]/g, '');
}

/** Cheap format check before we even touch the database. */
function isValidCodeFormat(code) {
  return new RegExp(`^[${ALPHABET}]{${CODE_LENGTH}}$`).test(code);
}

/**
 * Convert points to paise using the owner's rate.
 * Example: rate 1000 points = 2000 paise (Rs 20) -> 500 points = 1000 paise (Rs 10).
 * We round DOWN so the factory never pays more than the rate allows.
 */
function pointsToPaise(points, ratePoints, ratePaise) {
  if (!Number.isInteger(points) || points < 0) throw new Error('points must be a non-negative integer');
  if (!(ratePoints > 0) || !(ratePaise >= 0)) throw new Error('invalid conversion rate');
  return Math.floor((points * ratePaise) / ratePoints);
}

/** Format paise as a rupee string, e.g. 2050 -> "₹20.50" */
function formatRupees(paise) {
  return '₹' + (paise / 100).toFixed(2);
}

/** Very small UPI ID check: name@bank */
function isValidUpi(upi) {
  return /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/.test(String(upi || '').trim());
}

module.exports = {
  ALPHABET, CODE_LENGTH, generateCode, normalizeCode, isValidCodeFormat,
  pointsToPaise, formatRupees, isValidUpi,
};
