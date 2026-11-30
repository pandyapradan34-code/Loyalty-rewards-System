const app = require('./app');

const PORT = Number(process.env.OWNER_PORT || 4000);
app.listen(PORT, () => console.log(`Owner portal running at http://localhost:${PORT}`));
