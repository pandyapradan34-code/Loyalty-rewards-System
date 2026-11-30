const app = require('./app');

const PORT = Number(process.env.CUSTOMER_PORT || 3000);
app.listen(PORT, () => console.log(`Customer app running at http://localhost:${PORT}`));
