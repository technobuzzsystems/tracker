const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const moment = require('moment-timezone');
const { isSuperAdmin, isCompanyAdmin, isBranchAdmin, isManagement } = require('../../utils/roleUtils');

const TZ = 'Asia/Kolkata';

let schemaEnsured = false;

async function ensureWorkLocationSchema() {
  if (schemaEnsured) return;
  await db.query(`
    CREATE TABLE IF NOT EXISTS work_location_logs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      user_id UUID REFERENCES users(id) ON DELETE SET NULL,
      company_id UUID,
      branch_id UUID,
      work_date DATE NOT NULL DEFAULT CURRENT_DATE,
      task_title VARCHAR(255),
      before_photo TEXT,
      before_time VARCHAR(50),
      before_timestamp TIMESTAMP WITH TIME ZONE,
      before_lat NUMERIC(10, 7),
      before_lng NUMERIC(10, 7),
      before_address TEXT,
      before_remarks TEXT,
      after_photo TEXT,
      after_time VARCHAR(50),
      after_timestamp TIMESTAMP WITH TIME ZONE,
      after_lat NUMERIC(10, 7),
      after_lng NUMERIC(10, 7),
      after_address TEXT,
      after_remarks TEXT,
      status VARCHAR(30) NOT NULL DEFAULT 'in_progress',
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_work_loc_employee ON work_location_logs(employee_id);
    CREATE INDEX IF NOT EXISTS idx_work_loc_company ON work_location_logs(company_id);
    CREATE INDEX IF NOT EXISTS idx_work_loc_branch ON work_location_logs(branch_id);
    CREATE INDEX IF NOT EXISTS idx_work_loc_date ON work_location_logs(work_date);
  `);
  schemaEnsured = true;
}

async function ensureEmployeeForUser(user) {
  if (user.employee_id) return user.employee_id;
  const { rows } = await db.query(
    'SELECT id FROM employees WHERE user_id = $1 AND deleted_at IS NULL LIMIT 1',
    [user.id]
  );
  if (rows.length > 0) return rows[0].id;

  const codeRes = await db.query(
    `SELECT employee_code FROM employees WHERE employee_code ~ '^ADM[0-9]+$' ORDER BY employee_code DESC LIMIT 1`
  );
  let nextNum = 1;
  if (codeRes.rows.length > 0) {
    const m = codeRes.rows[0].employee_code.match(/(\d+)$/);
    if (m) nextNum = parseInt(m[1], 10) + 1;
  }
  const empCode = `ADM${String(nextNum).padStart(3, '0')}`;
  let companyId = user.company_id || null;
  let branchId = user.branch_id || null;
  if (!companyId) {
    const compRes = await db.query('SELECT id FROM companies ORDER BY created_at ASC LIMIT 1');
    if (compRes.rows.length > 0) companyId = compRes.rows[0].id;
  }
  if (!branchId && companyId) {
    const brRes = await db.query('SELECT id FROM branches WHERE company_id = $1 ORDER BY created_at ASC LIMIT 1', [companyId]);
    if (brRes.rows.length > 0) branchId = brRes.rows[0].id;
  }
  const ins = await db.query(
    `INSERT INTO employees (user_id, employee_code, company_id, branch_id, first_name, last_name, hire_date, joining_date, employment_type, salary_type, base_salary, status, created_by, updated_by)
     VALUES ($1, $2, $3, $4, $5, $6, CURRENT_DATE, CURRENT_DATE, 'full_time', 'monthly', 1, 'active', $1, $1)
     RETURNING id`,
    [user.id, empCode, companyId, branchId, user.first_name || 'Admin', user.last_name || 'User']
  );
  return ins.rows[0].id;
}

function getExactIndianTime() {
  const m = moment().tz(TZ);
  return {
    workDate: m.format('YYYY-MM-DD'),
    displayTime: m.format('DD MMM YYYY, hh:mm:ss A [IST]'),
    shortTime: m.format('hh:mm:ss A'),
    isoTimestamp: m.toISOString()
  };
}

exports.getMyWorkLocations = async (user, query = {}) => {
  await ensureWorkLocationSchema();
  const employeeId = await ensureEmployeeForUser(user);

  const params = [employeeId];
  let dateClause = '';
  if (query.date && /^\d{4}-\d{2}-\d{2}$/.test(query.date)) {
    params.push(query.date);
    dateClause = `AND w.work_date = $${params.length}`;
  }

  const sql = `
    SELECT w.*,
           e.employee_code,
           COALESCE(NULLIF(TRIM(e.first_name), ''), u.first_name) AS first_name,
           COALESCE(NULLIF(TRIM(e.last_name), ''), u.last_name) AS last_name,
           TRIM(COALESCE(NULLIF(TRIM(e.first_name), ''), u.first_name, '') || ' ' || COALESCE(NULLIF(TRIM(e.last_name), ''), u.last_name, '')) AS employee_name,
           COALESCE(r.name, 'Employee') AS user_role,
           b.branch_name,
           c.name AS company_name,
           d.name AS department_name
    FROM work_location_logs w
    JOIN employees e ON w.employee_id = e.id
    LEFT JOIN users u ON COALESCE(w.user_id, e.user_id) = u.id
    LEFT JOIN roles r ON u.role_id = r.id
    LEFT JOIN branches b ON COALESCE(w.branch_id, e.branch_id) = b.id
    LEFT JOIN companies c ON COALESCE(w.company_id, e.company_id) = c.id
    LEFT JOIN departments d ON e.department_id = d.id
    WHERE w.employee_id = $1 ${dateClause}
    ORDER BY w.work_date DESC, w.created_at DESC
    LIMIT 100
  `;

  const { rows } = await db.query(sql, params);
  return rows;
};

exports.getAllWorkLocations = async (user, query = {}) => {
  await ensureWorkLocationSchema();

  const conditions = ['1=1'];
  const params = [];

  if (isSuperAdmin(user.role)) {
    if (query.companyId) {
      params.push(query.companyId);
      conditions.push(`COALESCE(w.company_id, e.company_id) = $${params.length}`);
    }
    if (query.branchId) {
      params.push(query.branchId);
      conditions.push(`COALESCE(w.branch_id, e.branch_id) = $${params.length}`);
    }
  } else if (isBranchAdmin(user.role)) {
    if (user.branch_id) {
      params.push(user.branch_id);
      conditions.push(`COALESCE(w.branch_id, e.branch_id) = $${params.length}`);
    } else if (user.company_id) {
      params.push(user.company_id);
      conditions.push(`COALESCE(w.company_id, e.company_id) = $${params.length}`);
    }
  } else if (isCompanyAdmin(user.role) || isManagement(user.role)) {
    if (user.company_id) {
      params.push(user.company_id);
      conditions.push(`COALESCE(w.company_id, e.company_id) = $${params.length}`);
    }
    if (query.branchId) {
      params.push(query.branchId);
      conditions.push(`COALESCE(w.branch_id, e.branch_id) = $${params.length}`);
    }
  } else {
    const employeeId = await ensureEmployeeForUser(user);
    params.push(employeeId);
    conditions.push(`w.employee_id = $${params.length}`);
  }

  if (query.date && /^\d{4}-\d{2}-\d{2}$/.test(query.date)) {
    params.push(query.date);
    conditions.push(`w.work_date = $${params.length}`);
  }

  if (query.status && ['in_progress', 'completed'].includes(query.status)) {
    params.push(query.status);
    conditions.push(`w.status = $${params.length}`);
  }

  if (query.search && String(query.search).trim()) {
    params.push(`%${String(query.search).trim()}%`);
    const idx = params.length;
    conditions.push(`(
      e.first_name ILIKE $${idx} OR
      e.last_name ILIKE $${idx} OR
      e.employee_code ILIKE $${idx} OR
      w.task_title ILIKE $${idx} OR
      w.before_address ILIKE $${idx} OR
      w.after_address ILIKE $${idx} OR
      b.branch_name ILIKE $${idx}
    )`);
  }

  const sql = `
    SELECT w.*,
           e.employee_code,
           COALESCE(NULLIF(TRIM(e.first_name), ''), u.first_name) AS first_name,
           COALESCE(NULLIF(TRIM(e.last_name), ''), u.last_name) AS last_name,
           TRIM(COALESCE(NULLIF(TRIM(e.first_name), ''), u.first_name, '') || ' ' || COALESCE(NULLIF(TRIM(e.last_name), ''), u.last_name, '')) AS employee_name,
           COALESCE(r.name, 'Employee') AS user_role,
           b.branch_name,
           c.name AS company_name,
           d.name AS department_name
    FROM work_location_logs w
    JOIN employees e ON w.employee_id = e.id
    LEFT JOIN users u ON COALESCE(w.user_id, e.user_id) = u.id
    LEFT JOIN roles r ON u.role_id = r.id
    LEFT JOIN branches b ON COALESCE(w.branch_id, e.branch_id) = b.id
    LEFT JOIN companies c ON COALESCE(w.company_id, e.company_id) = c.id
    LEFT JOIN departments d ON e.department_id = d.id
    WHERE ${conditions.join(' AND ')}
    ORDER BY w.work_date DESC, w.updated_at DESC, w.created_at DESC
    LIMIT 300
  `;

  const { rows } = await db.query(sql, params);
  return rows;
};

exports.uploadWorkLocationPhoto = async (user, body = {}) => {
  await ensureWorkLocationSchema();
  const employeeId = await ensureEmployeeForUser(user);

  const stage = String(body.stage || 'BEFORE').toUpperCase();
  const photoDataUrl = body.photoDataUrl || body.photo;
  if (!photoDataUrl || typeof photoDataUrl !== 'string') {
    throw new AppError('Work location camera photo is required.', 400);
  }

  const lat = Number(body.latitude);
  const lng = Number(body.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
    throw new AppError('Valid live GPS location (Latitude & Longitude) is required.', 400);
  }

  const address = body.address ? String(body.address).trim() : `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
  const remarks = body.remarks ? String(body.remarks).trim() : null;
  const taskTitle = body.taskTitle ? String(body.taskTitle).trim() : null;
  const { workDate, displayTime, isoTimestamp } = getExactIndianTime();

  // Check employee's company_id & branch_id
  const empRes = await db.query('SELECT company_id, branch_id FROM employees WHERE id = $1', [employeeId]);
  const companyId = empRes.rows[0]?.company_id || user.company_id || null;
  const branchId = empRes.rows[0]?.branch_id || user.branch_id || null;

  if (stage === 'BEFORE') {
    // If logId is provided, update its before_photo; otherwise create a new work location entry
    if (body.logId) {
      const canEditAny = isSuperAdmin(user.role) || isCompanyAdmin(user.role) || isBranchAdmin(user.role) || isManagement(user.role);
      const upd = await db.query(
        `UPDATE work_location_logs
         SET before_photo = $1,
             before_time = $2,
             before_timestamp = $3,
             before_lat = $4,
             before_lng = $5,
             before_address = $6,
             before_remarks = COALESCE($7, before_remarks),
             task_title = COALESCE($8, task_title),
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $9 ${canEditAny ? '' : 'AND employee_id = $10'}
         RETURNING *`,
        canEditAny
          ? [photoDataUrl, displayTime, isoTimestamp, lat, lng, address, remarks, taskTitle, body.logId]
          : [photoDataUrl, displayTime, isoTimestamp, lat, lng, address, remarks, taskTitle, body.logId, employeeId]
      );
      if (upd.rows.length > 0) return upd.rows[0];
    }

    const ins = await db.query(
      `INSERT INTO work_location_logs (
        employee_id, user_id, company_id, branch_id, work_date, task_title,
        before_photo, before_time, before_timestamp, before_lat, before_lng, before_address, before_remarks,
        status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'in_progress')
      RETURNING *`,
      [
        employeeId,
        user.id,
        companyId,
        branchId,
        workDate,
        taskTitle || 'Site / Work Location Task',
        photoDataUrl,
        displayTime,
        isoTimestamp,
        lat,
        lng,
        address,
        remarks
      ]
    );
    return ins.rows[0];
  } else if (stage === 'AFTER') {
    // Find target log by logId or latest open log for this user/scope today
    let targetId = body.logId || null;
    if (!targetId) {
      let openQuery = `SELECT id FROM work_location_logs WHERE employee_id = $1 AND after_photo IS NULL ORDER BY created_at DESC LIMIT 1`;
      let openParams = [employeeId];

      if (isSuperAdmin(user.role)) {
        openQuery = `SELECT id FROM work_location_logs WHERE after_photo IS NULL ORDER BY created_at DESC LIMIT 1`;
        openParams = [];
      } else if (isBranchAdmin(user.role) && user.branch_id) {
        openQuery = `SELECT id FROM work_location_logs WHERE (employee_id = $1 OR branch_id = $2) AND after_photo IS NULL ORDER BY created_at DESC LIMIT 1`;
        openParams = [employeeId, user.branch_id];
      } else if ((isCompanyAdmin(user.role) || isManagement(user.role)) && user.company_id) {
        openQuery = `SELECT id FROM work_location_logs WHERE (employee_id = $1 OR company_id = $2) AND after_photo IS NULL ORDER BY created_at DESC LIMIT 1`;
        openParams = [employeeId, user.company_id];
      }

      const openLog = await db.query(openQuery, openParams);
      if (openLog.rows.length > 0) {
        targetId = openLog.rows[0].id;
      }
    }

    if (targetId) {
      const upd = await db.query(
        `UPDATE work_location_logs
         SET after_photo = $1,
             after_time = $2,
             after_timestamp = $3,
             after_lat = $4,
             after_lng = $5,
             after_address = $6,
             after_remarks = COALESCE($7, after_remarks),
             task_title = COALESCE($8, task_title),
             status = 'completed',
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $9
         RETURNING *`,
        [photoDataUrl, displayTime, isoTimestamp, lat, lng, address, remarks, taskTitle, targetId]
      );
      if (upd.rows.length > 0) return upd.rows[0];
    }

    // If no open BEFORE log exists, still allow uploading AFTER photo directly in a new record
    const ins = await db.query(
      `INSERT INTO work_location_logs (
        employee_id, user_id, company_id, branch_id, work_date, task_title,
        after_photo, after_time, after_timestamp, after_lat, after_lng, after_address, after_remarks,
        status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'completed')
      RETURNING *`,
      [
        employeeId,
        user.id,
        companyId,
        branchId,
        workDate,
        taskTitle || 'Site / Work Location Task',
        photoDataUrl,
        displayTime,
        isoTimestamp,
        lat,
        lng,
        address,
        remarks
      ]
    );
    return ins.rows[0];
  } else {
    throw new AppError('Invalid stage. Must be BEFORE or AFTER.', 400);
  }
};

exports.deleteWorkLocation = async (user, id) => {
  await ensureWorkLocationSchema();
  const employeeId = await ensureEmployeeForUser(user);

  const existing = await db.query('SELECT * FROM work_location_logs WHERE id = $1', [id]);
  if (existing.rows.length === 0) {
    throw new AppError('Work location record not found.', 404);
  }

  const log = existing.rows[0];
  if (!isSuperAdmin(user.role) && !isCompanyAdmin(user.role) && !isBranchAdmin(user.role) && !isManagement(user.role)) {
    if (log.employee_id !== employeeId) {
      throw new AppError('You can only delete your own work location logs.', 403);
    }
  }

  await db.query('DELETE FROM work_location_logs WHERE id = $1', [id]);
  return { id };
};
