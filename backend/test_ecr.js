const db = require('./src/config/database');
const comp = require('./src/modules/compliance/compliance.service');

async function test() {
  try {
    const res = await comp.generateEcrText(8, 2026);
    console.log("ECR:", res);
    
    const sum = await comp.getPfSummary(8, 2026);
    console.log("Summary:", sum);
    
    process.exit(0);
  } catch(e) {
    console.error(e);
    process.exit(1);
  }
}
test();
