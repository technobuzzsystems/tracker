const db = require('../src/config/database');

async function fixOrphanBranches() {
  const company = await db.query("SELECT id FROM companies WHERE deleted_at IS NULL ORDER BY created_at ASC LIMIT 1");
  if (company.rows.length === 0) return;
  const companyId = company.rows[0].id;

  console.log('Linking orphan branches to company:', companyId);
  await db.query(`
    UPDATE branches 
    SET company_id = $1 
    WHERE company_id NOT IN (SELECT id FROM companies WHERE deleted_at IS NULL) 
       OR company_id IS NULL
  `, [companyId]);

  console.log('Orphan branches updated successfully!');
}
fixOrphanBranches().catch(console.error);
