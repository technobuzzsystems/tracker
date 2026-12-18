const db = require('./src/config/database');
(async () => {
  try {
    await db.query("ALTER TYPE leave_request_status ADD VALUE IF NOT EXISTS 'cancelled';");
    console.log("Added cancelled");
  } catch (e) {
    console.log(e.message);
  }
  
  try {
    await db.query("ALTER TYPE leave_request_status ADD VALUE IF NOT EXISTS 'cancellation_requested';");
    console.log("Added cancellation_requested");
  } catch (e) {
    console.log(e.message);
  }
  process.exit(0);
})();
