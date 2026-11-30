// JWT authentication + role checks
const jwt = require('jsonwebtoken');
const pool = require('../db');

function signToken(user) {
  return jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '7d' });
}

// Verifies the "Authorization: Bearer <token>" header and loads the user
async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Please log in' });

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'Session expired, please log in again' });
  }

  // Always re-read the user so a blocked user is stopped immediately
  const [rows] = await pool.query(
    'SELECT id, name, email, phone, role, points, is_blocked, created_at FROM users WHERE id = ?', [payload.id]
  );
  const user = rows[0];
  if (!user) return res.status(401).json({ error: 'Account not found' });
  if (user.is_blocked) return res.status(403).json({ error: 'Your account has been blocked. Contact support.' });

  req.user = user;
  next();
}

function requireRole(role) {
  return (req, res, next) => {
    if (!req.user || req.user.role !== role) return res.status(403).json({ error: 'Not allowed' });
    next();
  };
}

module.exports = { signToken, requireAuth, requireRole };
