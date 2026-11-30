// CUSTOMER APP - what buyers use on their phone (sign up, scan QR, points, vouchers, profile)
const path = require('path');
const express = require('express');
const createApp = require('../shared/create-app');
const authRoutes = require('../shared/auth-routes');

module.exports = createApp((app) => {
  app.use('/api/auth', authRoutes('customer'));          // /api/auth/customer/register, /login, /me
  app.use('/api/customer', require('./routes/customer'));

  // QR scanner library served from node_modules (no CDN needed)
  app.get('/vendor/html5-qrcode.min.js', (req, res) =>
    res.sendFile(require.resolve('html5-qrcode/html5-qrcode.min.js')));

  // Pages: /login /signup /home /scan /rewards /history /profile /redeem?code=...
  app.get('/', (req, res) => res.redirect('/home'));
  app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));
});
