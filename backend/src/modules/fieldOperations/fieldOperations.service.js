const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const { isSuperAdmin, isBranchAdmin, normalizeRole } = require('../../utils/roleUtils');

let schemaReady = false;

async function ensureSchema() {
  if (schemaReady) return;
  await db.query(`
    CREATE TABLE IF NOT EXISTS street_zones (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      company_id UUID,
      name VARCHAR(120) NOT NULL,
      code VARCHAR(40),
      created_by UUID,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS street_wards (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      company_id UUID,
      zone_id UUID REFERENCES street_zones(id) ON DELETE CASCADE,
      name VARCHAR(120) NOT NULL,
      code VARCHAR(40),
      created_by UUID,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS street_rosters (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      company_id UUID,
      employee_id UUID NOT NULL,
      supervisor_id UUID,
      work_area_id UUID,
      zone_id UUID,
      ward_id UUID,
      roster_type VARCHAR(20) DEFAULT 'recurring',
      start_date DATE NOT NULL,
      end_date DATE,
      shift_start VARCHAR(10) DEFAULT '08:00',
      shift_end VARCHAR(10) DEFAULT '16:30',
      status VARCHAR(20) DEFAULT 'published',
      created_by UUID,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS employee_breaks (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      employee_id UUID NOT NULL,
      session_id UUID,
      break_type VARCHAR(40) DEFAULT 'authorized',
      started_at TIMESTAMPTZ DEFAULT NOW(),
      ended_at TIMESTAMPTZ,
      duration_minutes INT DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS cleaning_inspections (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      company_id UUID,
      work_area_id UUID,
      employee_id UUID,
      inspector_id UUID NOT NULL,
      inspection_date DATE DEFAULT CURRENT_DATE,
      outcome VARCHAR(20) NOT NULL,
      notes TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS attendance_disputes (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      company_id UUID,
      employee_id UUID NOT NULL,
      attendance_date DATE DEFAULT CURRENT_DATE,
      reason TEXT NOT NULL,
      supervisor_note TEXT,
      reviewer_id UUID,
      reviewer_decision VARCHAR(20) DEFAULT 'pending',
      reviewer_reason TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
  schemaReady = true;
}

exports.ensureSchema = ensureSchema;

exports.listZones = async (user) => {
  await ensureSchema();
  const { rows } = await db.query(
    `SELECT * FROM street_zones WHERE ($1::uuid IS NULL OR company_id = $1) ORDER BY name ASC`,
    [isSuperAdmin(normalizeRole(user.role)) ? null : user.company_id]
  );
  return rows;
};

exports.createZone = async (user, { name, code }) => {
  await ensureSchema();
  if (!name) throw new AppError('Zone name is required.', 400);
  const { rows } = await db.query(
    `INSERT INTO street_zones (company_id, name, code, created_by) VALUES ($1, $2, $3, $4) RETURNING *`,
    [user.company_id, name.trim(), code || null, user.id]
  );
  return rows[0];
};

exports.listWards = async (user, zoneId) => {
  await ensureSchema();
  const { rows } = await db.query(
    `SELECT w.*, z.name AS zone_name
     FROM street_wards w
     LEFT JOIN street_zones z ON w.zone_id = z.id
     WHERE ($1::uuid IS NULL OR w.company_id = $1)
       AND ($2::uuid IS NULL OR w.zone_id = $2)
     ORDER BY w.name ASC`,
    [isSuperAdmin(normalizeRole(user.role)) ? null : user.company_id, zoneId || null]
  );
  return rows;
};

exports.createWard = async (user, { zoneId, name, code }) => {
  await ensureSchema();
  if (!name) throw new AppError('Ward name is required.', 400);
  const { rows } = await db.query(
    `INSERT INTO street_wards (company_id, zone_id, name, code, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [user.company_id, zoneId || null, name.trim(), code || null, user.id]
  );
  return rows[0];
};

exports.listRosters = async (user, { date } = {}) => {
  await ensureSchema();
  const role = normalizeRole(user.role);
  const targetDate = date || new Date().toISOString().slice(0, 10);
  const conds = [`(r.start_date <= $1::date AND (r.end_date IS NULL OR r.end_date >= $1::date))`];
  const params = [targetDate];
  if (!isSuperAdmin(role) && user.company_id) {
    params.push(user.company_id);
    conds.push(`r.company_id = $${params.length}`);
  }
  if (isBranchAdmin(role)) {
    params.push(user.id);
    conds.push(`e.created_by = $${params.length}`);
  } else if (role === 'EMPLOYEE' && user.employee_id) {
    params.push(user.employee_id);
    conds.push(`r.employee_id = $${params.length}`);
  }

  const { rows } = await db.query(
    `SELECT r.*,
            e.employee_code,
            TRIM(COALESCE(e.first_name, '') || ' ' || COALESCE(e.last_name, '')) AS employee_name,
            w.route_name AS street_name,
            z.name AS zone_name,
            wd.name AS ward_name
     FROM street_rosters r
     JOIN employees e ON r.employee_id = e.id
     LEFT JOIN employee_work_areas w ON r.work_area_id = w.id
     LEFT JOIN street_zones z ON r.zone_id = z.id
     LEFT JOIN street_wards wd ON r.ward_id = wd.id
     WHERE ${conds.join(' AND ')}
     ORDER BY r.created_at DESC`,
    params
  );
  return rows;
};

exports.createRoster = async (user, body) => {
  await ensureSchema();
  const { employeeId, workAreaId, zoneId, wardId, rosterType = 'recurring', startDate, endDate, shiftStart = '08:00', shiftEnd = '16:30' } = body;
  if (!employeeId || !startDate) throw new AppError('employeeId and startDate are required.', 400);
  const { rows } = await db.query(
    `INSERT INTO street_rosters
      (company_id, employee_id, supervisor_id, work_area_id, zone_id, ward_id, roster_type, start_date, end_date, shift_start, shift_end, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     RETURNING *`,
    [user.company_id, employeeId, user.id, workAreaId || null, zoneId || null, wardId || null, rosterType, startDate, endDate || null, shiftStart, shiftEnd, user.id]
  );
  return rows[0];
};

exports.startBreak = async (user, { breakType = 'authorized' } = {}) => {
  await ensureSchema();
  if (!user.employee_id) throw new AppError('Employee profile required.', 400);
  const { rows: open } = await db.query(
    `SELECT id FROM employee_breaks WHERE employee_id = $1 AND ended_at IS NULL LIMIT 1`,
    [user.employee_id]
  );
  if (open.length > 0) throw new AppError('You already have an active break.', 400);

  const { rows: sess } = await db.query(
    `SELECT id FROM work_area_tracking_sessions WHERE employee_id = $1 AND status = 'active' ORDER BY started_at DESC LIMIT 1`,
    [user.employee_id]
  );
  const { rows } = await db.query(
    `INSERT INTO employee_breaks (employee_id, session_id, break_type) VALUES ($1, $2, $3) RETURNING *`,
    [user.employee_id, sess[0]?.id || null, breakType]
  );
  return rows[0];
};

exports.endBreak = async (user) => {
  await ensureSchema();
  if (!user.employee_id) throw new AppError('Employee profile required.', 400);
  const { rows } = await db.query(
    `UPDATE employee_breaks
     SET ended_at = NOW(),
         duration_minutes = GREATEST(1, ROUND(EXTRACT(EPOCH FROM (NOW() - started_at)) / 60.0))::int
     WHERE id = (SELECT id FROM employee_breaks WHERE employee_id = $1 AND ended_at IS NULL ORDER BY started_at DESC LIMIT 1)
     RETURNING *`,
    [user.employee_id]
  );
  if (rows.length === 0) throw new AppError('No active break found.', 400);
  return rows[0];
};

exports.listInspections = async (user) => {
  await ensureSchema();
  const { rows } = await db.query(
    `SELECT i.*,
            w.route_name AS street_name,
            TRIM(COALESCE(e.first_name, '') || ' ' || COALESCE(e.last_name, '')) AS employee_name,
            TRIM(COALESCE(ins.first_name, '') || ' ' || COALESCE(ins.last_name, '')) AS inspector_name
     FROM cleaning_inspections i
     LEFT JOIN employee_work_areas w ON i.work_area_id = w.id
     LEFT JOIN employees e ON i.employee_id = e.id
     LEFT JOIN users ins ON i.inspector_id = ins.id
     WHERE ($1::uuid IS NULL OR i.company_id = $1)
     ORDER BY i.created_at DESC
     LIMIT 100`,
    [isSuperAdmin(normalizeRole(user.role)) ? null : user.company_id]
  );
  return rows;
};

exports.createInspection = async (user, { workAreaId, employeeId, outcome, notes }) => {
  await ensureSchema();
  if (!['pass', 'rework'].includes(outcome)) throw new AppError('Outcome must be pass or rework.', 400);
  const { rows } = await db.query(
    `INSERT INTO cleaning_inspections (company_id, work_area_id, employee_id, inspector_id, outcome, notes)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [user.company_id, workAreaId || null, employeeId || null, user.id, outcome, notes || null]
  );
  return rows[0];
};

exports.listDisputes = async (user) => {
  await ensureSchema();
  const role = normalizeRole(user.role);
  const conds = [];
  const params = [];
  if (!isSuperAdmin(role) && user.company_id) {
    params.push(user.company_id);
    conds.push(`d.company_id = $${params.length}`);
  }
  if (isBranchAdmin(role)) {
    params.push(user.id);
    conds.push(`e.created_by = $${params.length}`);
  } else if (role === 'EMPLOYEE' && user.employee_id) {
    params.push(user.employee_id);
    conds.push(`d.employee_id = $${params.length}`);
  }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const { rows } = await db.query(
    `SELECT d.*,
            e.employee_code,
            TRIM(COALESCE(e.first_name, '') || ' ' || COALESCE(e.last_name, '')) AS employee_name
     FROM attendance_disputes d
     JOIN employees e ON d.employee_id = e.id
     ${where}
     ORDER BY d.created_at DESC
     LIMIT 100`,
    params
  );
  return rows;
};

exports.createDispute = async (user, { attendanceDate, reason }) => {
  await ensureSchema();
  if (!user.employee_id) throw new AppError('Employee profile required.', 400);
  if (!reason) throw new AppError('Reason is required.', 400);
  const { rows } = await db.query(
    `INSERT INTO attendance_disputes (company_id, employee_id, attendance_date, reason)
     VALUES ($1, $2, $3, $4) RETURNING *`,
    [user.company_id, user.employee_id, attendanceDate || new Date().toISOString().slice(0, 10), reason]
  );
  return rows[0];
};

exports.reviewDispute = async (user, id, { supervisorNote, reviewerDecision, reviewerReason }) => {
  await ensureSchema();
  const { rows } = await db.query(
    `UPDATE attendance_disputes
     SET supervisor_note = COALESCE($1, supervisor_note),
         reviewer_decision = COALESCE($2, reviewer_decision),
         reviewer_reason = COALESCE($3, reviewer_reason),
         reviewer_id = CASE WHEN $2 IS NOT NULL THEN $4 ELSE reviewer_id END,
         updated_at = NOW()
     WHERE id = $5
     RETURNING *`,
    [supervisorNote || null, reviewerDecision || null, reviewerReason || null, user.id, id]
  );
  if (rows.length === 0) throw new AppError('Dispute not found.', 404);
  return rows[0];
};

const REPORT_DIRECTORY = [
  { code: 'R01', name: 'Daily attendance and roster reconciliation' },
  { code: 'R02', name: 'Missing starts and confirmed absences' },
  { code: 'R03', name: 'Late starts and grace periods' },
  { code: 'R04', name: 'Early checkout and missing stop receipts' },
  { code: 'R05', name: 'Eight-hour work summary' },
  { code: 'R06', name: 'Confirmed outside-street incidents' },
  { code: 'R07', name: 'Signal loss and delayed updates' },
  { code: 'R08', name: 'Shift movement history on demand' },
  { code: 'R09', name: 'Supervisor workload and follow-up' },
  { code: 'R10', name: 'Street staffing and observed coverage' },
  { code: 'R11', name: 'Ward attendance and staffing' },
  { code: 'R12', name: 'Zone workforce and staffing' },
  { code: 'R13', name: 'Verification results by reason' },
  { code: 'R14', name: 'Exceptions for independent review' },
  { code: 'R15', name: 'Manual corrections and approvals' },
  { code: 'R16', name: 'Device approvals and revocations' },
  { code: 'R17', name: 'Monthly attendance summary' },
  { code: 'R18', name: 'Cleaning inspections and rework' }
];

exports.getReport = async (user, { code = 'R01', startDate, endDate }) => {
  await ensureSchema();
  const sDate = startDate || new Date().toISOString().slice(0, 10);
  const eDate = endDate || sDate;
  const role = normalizeRole(user.role);
  const compFilter = isSuperAdmin(role) ? null : user.company_id;
  const supFilter = isBranchAdmin(role) ? user.id : null;

  let rows = [];
  if (code === 'R18') {
    rows = await exports.listInspections(user);
  } else if (code === 'R14' || code === 'R15') {
    rows = await exports.listDisputes(user);
  } else if (code === 'R06' || code === 'R13') {
    const res = await db.query(
      `SELECT ex.id, e.employee_code,
              TRIM(COALESCE(e.first_name, '') || ' ' || COALESCE(e.last_name, '')) AS employee_name,
              ex.reason_category, ex.exit_time, ex.return_time, ex.duration_minutes, ex.review_status
       FROM work_area_exits ex
       JOIN work_area_tracking_sessions s ON ex.session_id = s.id
       JOIN employees e ON s.employee_id = e.id
       WHERE ex.exit_time::date BETWEEN $1::date AND $2::date
         AND ($3::uuid IS NULL OR e.company_id = $3)
         AND ($4::uuid IS NULL OR e.created_by = $4)
       ORDER BY ex.exit_time DESC LIMIT 200`,
      [sDate, eDate, compFilter, supFilter]
    );
    rows = res.rows;
  } else {
    const res = await db.query(
      `SELECT e.employee_code,
              TRIM(COALESCE(e.first_name, '') || ' ' || COALESCE(e.last_name, '')) AS employee_name,
              a.date::text AS date, a.status, a.check_in, a.check_out, a.work_hours,
              COALESCE(s.current_zone_status, '—') AS zone_status,
              COALESCE((SELECT SUM(b.duration_minutes) FROM employee_breaks b WHERE b.session_id = s.id), 0)::int AS break_minutes
       FROM employees e
       LEFT JOIN attendance a ON a.employee_id = e.id AND a.date BETWEEN $1::date AND $2::date
       LEFT JOIN work_area_tracking_sessions s ON s.employee_id = e.id AND s.started_at::date = a.date
       WHERE e.deleted_at IS NULL AND e.status = 'active'
         AND ($3::uuid IS NULL OR e.company_id = $3)
         AND ($4::uuid IS NULL OR e.created_by = $4)
       ORDER BY a.date DESC NULLS LAST, e.employee_code ASC
       LIMIT 300`,
      [sDate, eDate, compFilter, supFilter]
    );
    rows = res.rows;
  }

  return { directory: REPORT_DIRECTORY, code, rows };
};
