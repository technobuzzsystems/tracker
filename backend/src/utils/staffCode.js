const db = require('../config/database');
const { normalizeRole } = require('./roleUtils');

let schemaReadyPromise = null;

function roleToPrefix(role) {
  const norm = normalizeRole(role);
  if (norm === 'EMPLOYEE') return 'EMP';
  if (norm === 'SUPERVISOR' || norm === 'BRANCH_ADMIN') return 'SUP';
  if (norm === 'INSPECTOR') return 'INS';
  if (norm === 'INDEPENDENT_REVIEWER') return 'REV';
  if (norm === 'HR') return 'HR';
  if (['TRACKER_ADMIN', 'ADMIN', 'COMPANY_ADMIN', 'SUPER_ADMIN'].includes(norm)) return 'ADM';
  return 'USR';
}

function formatCode(prefix, num) {
  return `${prefix}${String(num).padStart(3, '0')}`;
}

function ensureStaffCodeSchema() {
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      await db.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS staff_code VARCHAR(40)`);
      await db.query(`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_staff_code_uniq ON users (UPPER(staff_code)) WHERE staff_code IS NOT NULL`);
      await db.query(`
        CREATE TABLE IF NOT EXISTS staff_id_counters (
          prefix VARCHAR(16) PRIMARY KEY,
          last_number INT NOT NULL DEFAULT 0,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
    })().catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }
  return schemaReadyPromise;
}

async function getCurrentMaxNumber(prefix) {
  const regex = `^${prefix}([0-9]+)$`;
  const [uRes, eRes, cRes] = await Promise.all([
    db.query(
      `SELECT COALESCE(MAX(SUBSTRING(UPPER(staff_code) FROM $1)::int), 0)::int AS max_num
       FROM users WHERE staff_code IS NOT NULL AND UPPER(staff_code) ~ $1`,
      [regex]
    ),
    db.query(
      `SELECT COALESCE(MAX(SUBSTRING(UPPER(employee_code) FROM $1)::int), 0)::int AS max_num
       FROM employees WHERE employee_code IS NOT NULL AND UPPER(employee_code) ~ $1`,
      [regex]
    ),
    db.query(`SELECT last_number FROM staff_id_counters WHERE prefix = $1`, [prefix])
  ]);
  return Math.max(
    uRes.rows[0]?.max_num || 0,
    eRes.rows[0]?.max_num || 0,
    cRes.rows[0]?.last_number || 0
  );
}

async function peekNextStaffCode(role) {
  await ensureStaffCodeSchema();
  const prefix = roleToPrefix(role);
  const maxNum = await getCurrentMaxNumber(prefix);
  return { prefix, nextNumber: maxNum + 1, code: formatCode(prefix, maxNum + 1) };
}

async function allocateNextStaffCode(role) {
  await ensureStaffCodeSchema();
  const prefix = roleToPrefix(role);
  // Seed counter up to current max so manually created codes are never collided with.
  const currentMax = await getCurrentMaxNumber(prefix);
  await db.query(
    `INSERT INTO staff_id_counters (prefix, last_number, updated_at)
     VALUES ($1, $2, NOW())
     ON CONFLICT (prefix) DO UPDATE
       SET last_number = GREATEST(staff_id_counters.last_number, EXCLUDED.last_number),
           updated_at = NOW()`,
    [prefix, currentMax]
  );

  for (let attempt = 0; attempt < 25; attempt++) {
    const res = await db.query(
      `UPDATE staff_id_counters
       SET last_number = last_number + 1, updated_at = NOW()
       WHERE prefix = $1
       RETURNING last_number`,
      [prefix]
    );
    const num = res.rows[0]?.last_number || 1;
    const candidate = formatCode(prefix, num);
    const dup = await db.query(
      `SELECT 1 FROM users WHERE UPPER(staff_code) = UPPER($1)
       UNION ALL
       SELECT 1 FROM employees WHERE UPPER(employee_code) = UPPER($1)
       LIMIT 1`,
      [candidate]
    );
    if (dup.rowCount === 0) return candidate;
  }
  throw new Error(`Could not allocate unique staff code for prefix ${prefix}`);
}

module.exports = {
  roleToPrefix,
  ensureStaffCodeSchema,
  peekNextStaffCode,
  allocateNextStaffCode
};
