const db = require('./src/config/database'); db.query('SELECT 1').then(() => console.log('DB works')).catch(e => console.log('DB error', e.message));
