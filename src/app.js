// Express app (exported separately from server.js so tests can import it)
const path = require('path');
const express = require('express');
const helmet = require('helmet');
require('dotenv').config({ quiet: true });

if (!process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET is missing. Copy .env.example to .env and fill it in.');
}

const app = express();
app.set('trust proxy', 1); // correct client IP when deployed behind a proxy (Render/Railway)
app.use(helmet());
app.use(express.json({ limit: '100kb' }));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/customer', require('./routes/customer'));
app.use('/api/admin', require('./routes/admin'));
app.get('/api/health', (req, res) => res.json({ ok: true }));

app.use(express.static(path.join(__dirname, '..', 'public')));

// Unknown API route
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// Central error handler - never leak stack traces to the browser
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

module.exports = app;
