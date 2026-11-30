// Register / login / current user
const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const pool = require('./db');
const { signToken, requireAuth } = require('./middleware/auth');

/**
 * Builds the login routes for ONE app.
 *  role 'customer' -> /customer/register, /customer/login, /me   (used by customer-app)
 *  role 'admin'    -> /admin/login, /me                          (used by owner-app)
 * Each app only mounts its own routes, so the owner login does not even exist in the customer app.
 */
function authRoutes(role) {
const router = express.Router();

// Slow down password guessing: 20 login/register attempts per 15 minutes per IP
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: Number(process.env.AUTH_RATE_LIMIT || 20), standardHeaders: true, legacyHeaders: false });

if (role === 'customer') {
router.post('/customer/register', authLimiter, async (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const phone = String(req.body.phone || '').replace(/\s/g, '') || null;

  if (phone && !/^\+?\d{10,13}$/.test(phone)) return res.status(400).json({ error: 'Enter a valid mobile number' });
  if (!name || !email || !password) return res.status(400).json({ error: 'Name, email and password are required' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Enter a valid email' });
  if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });

  const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
  if (existing.length) return res.status(409).json({ error: 'An account with this email already exists' });

  const hash = await bcrypt.hash(password, 10);
  // Role is always "customer" here - admins are only created by the seed script
  const [result] = await pool.query(
    'INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)',
    [name, email, phone, hash, 'customer']
  );
  const user = { id: result.insertId, name, email, phone, role: 'customer', points: 0 };
  res.status(201).json({ token: signToken(user), user });
});

}

// Shared login logic. Each portal only accepts its own role, so a customer
// can never log in to the owner portal (and the owner never into the customer app).
function loginFor(role) {
  return async (req, res) => {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    const [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);
    const user = rows[0];
    // Same message for wrong email, wrong password and wrong portal -> no account probing
    if (!user || user.role !== role || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: 'Wrong email or password' });
    }
    if (user.is_blocked) return res.status(403).json({ error: 'Your account has been blocked. Contact support.' });

    res.json({
      token: signToken(user),
      user: { id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role, points: user.points },
    });
  };
}

router.post(`/${role}/login`, authLimiter, loginFor(role));

router.get('/me', requireAuth, (req, res) => res.json({ user: req.user }));
return router;
}

module.exports = authRoutes;
