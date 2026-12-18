const db = require('./src/config/database'); 
db.query("UPDATE employee_documents SET employee_id = '32e74a43-d68c-484b-a0de-be3d9e379e36' WHERE id = 12").then(() => { 
  console.log('ok'); 
  process.exit(0); 
});
