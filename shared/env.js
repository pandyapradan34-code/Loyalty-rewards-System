// Loads the ONE .env file in the project root, no matter which app folder you start from
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
