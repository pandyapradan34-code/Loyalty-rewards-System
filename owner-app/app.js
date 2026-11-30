// OWNER APP - the factory owner's portal (products, QR codes, vouchers, customers, settings)
const path = require('path');
const express = require('express');
const createApp = require('../shared/create-app');
const authRoutes = require('../shared/auth-routes');

module.exports = createApp((app) => {
  app.use('/api/auth', authRoutes('admin'));             // /api/auth/admin/login, /me
  app.use('/api/admin', require('./routes/admin'));

  // Pages: /login / (dashboard) /products /batches /vouchers /customers /activity /settings
  app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));
});
