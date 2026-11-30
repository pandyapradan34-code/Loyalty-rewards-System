// Common Express setup used by BOTH apps (security headers, JSON, errors)
require('./env');
const express = require('express');
const helmet = require('helmet');

function createApp(mountRoutesAndPages) {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET is missing. Copy .env.example to .env (in the project root) and fill it in.');
  }
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(express.json({ limit: '100kb' }));
  app.get('/api/health', (req, res) => res.json({ ok: true }));

  mountRoutesAndPages(app);

  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  });
  return app;
}

module.exports = createApp;
