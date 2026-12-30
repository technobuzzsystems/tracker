const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const moment = require('moment-timezone');
const { isSuperAdmin, isCompanyAdmin, isBranchAdmin, normalizeRole } = require('../../utils/roleUtils');
const sface = require('./sface.service');

const TZ = process.env.TZ || 'Asia/Kolkata';
const FACE_MATCH_THRESHOLD = 0.68; // 128D face-api Euclidean distance threshold (tolerant to dusty workplace / <50% score)

function getCurrentDateAndTime(bodyOrQuery = {}) {
  const m = moment().tz(TZ);
  const clientDate = bodyOrQuery.date;
  const clientTime = bodyOrQuery.time;
  const today = (typeof clientDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(clientDate))
    ? clientDate
    : m.format('YYYY-MM-DD');
  const now = (typeof clientTime === 'string' && /^\d{2}:\d{2}:\d{2}$/.test(clientTime))
    ? clientTime
    : m.format('HH:mm:ss');
  return { today, now };
}

function parseDescriptor(raw) {
  if (!raw) return null;
  const arr = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!Array.isArray(arr) || arr.length < 64) return null;
  return arr.map(Number);
}

function euclideanDistance(d1, d2) {
  if (!d1 || !d2 || d1.length !== d2.length) return 999;
  let sum = 0;
  for (let i = 0; i < d1.length; i++) {
    const diff = (Number(d1[i]) || 0) - (Number(d2[i]) || 0);
    sum += diff * diff;
  }
  return Math.sqrt(sum);
}

function haversineDistanceMeters(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371000; // Earth radius in meters
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

async function ensureEmployeeForUser(user) {
  if (user.employee_id) return user.employee_id;
  const { rows } = await db.query(
    'SELECT id FROM employees WHERE user_id = $1 AND deleted_at IS NULL LIMIT 1',
    [user.id]
  );
  if (rows.length > 0) return rows[0].id;

  // Auto-create an employee profile for admin users if missing
  const codeRes = await db.query(
    `SELECT employee_code FROM employees WHERE employee_code ~ '^ADM[0-9]+$' ORDER BY employee_code DESC LIMIT 1`
  );
  let nextNum = 1;
  if (codeRes.rows.length > 0) {
    const m = codeRes.rows[0].employee_code.match(/(\d+)$/);
    if (m) nextNum = parseInt(m[1], 10) + 1;
  }
  const empCode = `ADM${String(nextNum).padStart(3, '0')}`;
  const ins = await db.query(
    `INSERT INTO employees (user_id, employee_code, company_id, branch_id, first_name, last_name, hire_date, joining_date, employment_type, salary_type, base_salary, status, created_by, updated_by)
     VALUES ($1, $2, $3, $4, $5, $6, CURRENT_DATE, CURRENT_DATE, 'full_time', 'monthly', 1, 'active', $1, $1)
     RETURNING id`,
    [user.id, empCode, user.company_id, user.branch_id, user.first_name || 'Admin', user.last_name || 'User']
  );
  return ins.rows[0].id;
}

async function verifyLocationAgainstGeofence(companyId, branchId, latitude, longitude, accuracy, allowOutside = false) {
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
    if (allowOutside) return { distanceM: 0, geofence: null };
    throw new AppError('Valid GPS Geolocation (latitude & longitude) is required to mark attendance.', 400);
  }

  // Find active geofences for this branch or company
  const params = [];
  const conds = ['is_active = true'];
  if (branchId) {
    params.push(branchId);
    conds.push(`(branch_id = $${params.length} OR branch_id IS NULL)`);
  }
  if (companyId) {
    params.push(companyId);
    conds.push(`(company_id = $${params.length} OR company_id IS NULL)`);
  }

  const { rows: fences } = await db.query(
    `SELECT * FROM geofences WHERE ${conds.join(' AND ')} ORDER BY branch_id NULLS LAST, created_at DESC`,
    params
  );

  if (fences.length === 0) {
    return { distanceM: 0, geofence: null };
  }

  let bestFence = null;
  let minDistance = Infinity;

  for (const fence of fences) {
    const dist = haversineDistanceMeters(lat, lng, Number(fence.latitude), Number(fence.longitude));
    if (dist < minDistance) {
      minDistance = dist;
      bestFence = fence;
    }
  }

  const allowedRadius = Number(bestFence.radius_m) || 500;
  // Laptops without hardware GPS rely on Wi-Fi/cell towers which often drift by 500m-1500m
  const accuracyBuffer = Math.max(Number(accuracy) || 0, 1500);
  if (!allowOutside && minDistance > allowedRadius + accuracyBuffer) {
    throw new AppError(
      `Location outside allowed geofence "${bestFence.name}". Distance: ${Math.round(minDistance)}m (Allowed: ${allowedRadius}m).`,
      403
    );
  }

  return { distanceM: Number(minDistance.toFixed(2)), geofence: bestFence };
}

exports.getMyFaceAndGeoStatus = async (user, query = {}) => {
  const employeeId = await ensureEmployeeForUser(user);
  const { today } = getCurrentDateAndTime(query);

  const [faceRes, attRes, geoRes] = await Promise.all([
    db.query('SELECT id, employee_id, photo_data, status, consent_at, updated_at FROM employee_face_templates WHERE employee_id = $1', [employeeId]),
    db.query('SELECT * FROM attendance WHERE employee_id = $1 AND date = $2', [employeeId, today]),
    db.query(
      `SELECT * FROM geofences
       WHERE is_active = true
         AND ($1::uuid IS NULL OR company_id = $1 OR company_id IS NULL)
         AND ($2::uuid IS NULL OR branch_id = $2 OR branch_id IS NULL)
       ORDER BY branch_id NULLS LAST, created_at DESC`,
      [user.company_id || null, user.branch_id || null]
    )
  ]);

  const faceTemplate = faceRes.rows[0] || null;
  const record = attRes.rows[0] || null;

  return {
    employeeId,
    isFaceEnrolled: !!(faceTemplate && faceTemplate.status === 'approved'),
    faceTemplate: faceTemplate ? {
      id: faceTemplate.id,
      photoData: faceTemplate.photo_data,
      status: faceTemplate.status,
      updatedAt: faceTemplate.updated_at
    } : null,
    geofences: geoRes.rows,
    todayStatus: {
      hasPunchedIn: !!record,
      hasPunchedOut: !!(record && record.check_out),
      checkIn: record?.check_in || null,
      checkOut: record?.check_out || null,
      status: record?.status || null,
      workHours: record?.work_hours || null,
      punchMethod: record?.punch_method || null,
      checkInDistanceM: record?.check_in_distance_m || null
    }
  };
};

exports.enrolSelfFace = async (user, data) => {
  const employeeId = await ensureEmployeeForUser(user);
  const descriptor = parseDescriptor(data.descriptor);
  if (!descriptor) {
    throw new AppError('Valid 128-point face descriptor is required for face registration.', 400);
  }

  const photo = data.photoData || data.photoDataUrl || null;
  const { rows } = await db.query(
    `INSERT INTO employee_face_templates (employee_id, company_id, branch_id, descriptor, photo_data, status, enrolled_by, consent_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, 'approved', $6, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
     ON CONFLICT (employee_id) DO UPDATE SET
       descriptor = EXCLUDED.descriptor,
       photo_data = COALESCE(EXCLUDED.photo_data, employee_face_templates.photo_data),
       status = 'approved',
       enrolled_by = EXCLUDED.enrolled_by,
       updated_at = CURRENT_TIMESTAMP
     RETURNING id, employee_id, photo_data, status, updated_at`,
    [employeeId, user.company_id, user.branch_id, JSON.stringify(descriptor), photo, user.id]
  );

  return rows[0];
};

exports.essFaceGeoPunch = async (user, data) => {
  let targetEmployeeId = await ensureEmployeeForUser(user);
  const role = normalizeRole(user.role);
  const rawType = (data.type || data.action || 'in').toString().toLowerCase();
  const type = rawType === 'out' ? 'out' : 'in';
  const { latitude, longitude, accuracy } = data;
  const photoData = data.photoData || data.photoDataUrl || null;
  const descriptor = parseDescriptor(data.descriptor);

  if (!descriptor) {
    throw new AppError('Face scan is compulsory. Please look at the camera and scan your face.', 400);
  }

  // 1. Verify Geolocation & Geofence
  const { distanceM } = await verifyLocationAgainstGeofence(
    user.company_id,
    user.branch_id,
    latitude,
    longitude,
    accuracy
  );

  // 2. Verify Face against enrolled template (or match any enrolled branch employee if Admin/HR is testing!)
  const faceRes = await db.query(
    `SELECT ft.*, e.employee_code, e.first_name, e.last_name, e.company_id AS emp_company_id, e.branch_id AS emp_branch_id
     FROM employee_face_templates ft
     JOIN employees e ON ft.employee_id = e.id
     WHERE ft.employee_id = $1`,
    [targetEmployeeId]
  );

  let faceScore = 0;
  let matchedEmpLabel = null;
  let targetCompanyId = user.company_id;
  let targetBranchId = user.branch_id;

  const tryMatchBranchEmployee = async () => {
    const params = [];
    const conds = ['e.deleted_at IS NULL', "e.status = 'active'", "ft.status = 'approved'"];
    if (isBranchAdmin(role) && user.branch_id) {
      params.push(user.branch_id);
      conds.push(`e.branch_id = $${params.length}`);
    } else if (!isSuperAdmin(role) && user.company_id) {
      params.push(user.company_id);
      conds.push(`e.company_id = $${params.length}`);
    }
    const { rows: candidates } = await db.query(
      `SELECT e.id, e.employee_code, e.first_name, e.last_name, e.company_id, e.branch_id, ft.descriptor, ft.id AS face_template_id
       FROM employee_face_templates ft
       JOIN employees e ON ft.employee_id = e.id
       WHERE ${conds.join(' AND ')}`,
      params
    );
    let best = null;
    let minD = Infinity;
    for (const c of candidates) {
      const d = euclideanDistance(descriptor, parseDescriptor(c.descriptor));
      if (d < minD) {
        minD = d;
        best = c;
      }
    }
    if (best && minD <= FACE_MATCH_THRESHOLD) {
      return { best, minD };
    }
    return null;
  };

  if (faceRes.rows.length === 0) {
    // Before auto-enrolling, check if the scanned face belongs to an already-enrolled employee in the branch!
    const branchMatch = await tryMatchBranchEmployee();
    if (branchMatch) {
      targetEmployeeId = branchMatch.best.id;
      targetCompanyId = branchMatch.best.company_id || user.company_id;
      targetBranchId = branchMatch.best.branch_id || user.branch_id;
      faceScore = Number(Math.max(0, 1 - branchMatch.minD).toFixed(4));
      matchedEmpLabel = `${branchMatch.best.first_name} ${branchMatch.best.last_name} (${branchMatch.best.employee_code})`;
    } else if (data.autoEnrolFirstTime) {
      await exports.enrolSelfFace(user, { descriptor, photoData });
      faceScore = 1;
    } else {
      throw new AppError('Your face is not registered yet. Please click "Register Face" first.', 400);
    }
  } else {
    let sfaceMatchedHere = false;
    if (sface.isConfigured() && photoData) {
      try {
        const sf = await sface.verifyEmployeeSelfie(db, targetEmployeeId, photoData);
        if (sf.used) {
          if (sf.matched) {
            sfaceMatchedHere = true;
            faceScore = Number(Math.max(0, sf.score).toFixed(4));
            matchedEmpLabel = `${faceRes.rows[0].first_name} ${faceRes.rows[0].last_name} (${faceRes.rows[0].employee_code})`;
          } else {
            throw new AppError(`Face did not match (${sf.confidence}% similarity). Please center your full face and retry.`, 400);
          }
        }
      } catch (sfErr) {
        if (sfErr instanceof AppError) throw sfErr;
        if (sfErr.status === 422) throw new AppError(sfErr.message || 'No clear face detected in selfie.', 400);
        console.warn('[SFace] essFaceGeoPunch warning, falling back to descriptor:', sfErr.message);
      }
    }
    if (!sfaceMatchedHere) {
      const storedDescriptor = parseDescriptor(faceRes.rows[0].descriptor);
      const dist = euclideanDistance(descriptor, storedDescriptor);
      if (dist <= FACE_MATCH_THRESHOLD) {
        faceScore = Number(Math.max(0, 1 - dist).toFixed(4));
        matchedEmpLabel = `${faceRes.rows[0].first_name} ${faceRes.rows[0].last_name} (${faceRes.rows[0].employee_code})`;
      } else {
        // Scanned face did not match the logged-in user's own face.
        // Check if an Admin/User is scanning another enrolled employee's face (e.g., Sudarshan Bangar EMP014)!
        const branchMatch = await tryMatchBranchEmployee();
        if (branchMatch) {
          targetEmployeeId = branchMatch.best.id;
          targetCompanyId = branchMatch.best.company_id || user.company_id;
          targetBranchId = branchMatch.best.branch_id || user.branch_id;
        faceScore = Number(Math.max(0, 1 - branchMatch.minD).toFixed(4));
        matchedEmpLabel = `${branchMatch.best.first_name} ${branchMatch.best.last_name} (${branchMatch.best.employee_code})`;
        } else {
          throw new AppError(
            `Face verification failed! Scanned face does not match your registered profile (score: ${(Math.max(0, 1 - dist) * 100).toFixed(0)}%).`,
            403
          );
        }
      }
    }
  }

  const { today, now } = getCurrentDateAndTime(data);

  const { rows: existing } = await db.query(
    'SELECT * FROM attendance WHERE employee_id = $1 AND date = $2 AND deleted_at IS NULL',
    [targetEmployeeId, today]
  );

  if (type === 'in') {
    if (existing.length > 0) {
      throw new AppError(
        matchedEmpLabel
          ? `${matchedEmpLabel} has already punched in for today at ${existing[0].check_in}.`
          : 'Already punched in for today.',
        400
      );
    }

    const locText = data.address ? `📍 ${data.address}` : `📍 ${Number(latitude).toFixed(5)}, ${Number(longitude).toFixed(5)}`;

    const { rows } = await db.query(
      `INSERT INTO attendance (
         employee_id, company_id, branch_id, date, status, check_in, is_reviewed,
         check_in_lat, check_in_lng, check_in_accuracy, check_in_distance_m,
         check_in_photo, check_in_face_score, punch_method, remarks, marked_by, created_by
       )
       VALUES ($1, $2, $3, $4, 'present', $5, false, $6, $7, $8, $9, $10, $11, 'ess_face_geo', $12, $13, $13)
       RETURNING *`,
      [
        targetEmployeeId, targetCompanyId, targetBranchId, today, now,
        latitude, longitude, accuracy || null, distanceM,
        photoData || null, faceScore, locText, user.id
      ]
    );
    return {
      action: 'punch_in',
      record: rows[0],
      distanceM,
      faceScore,
      matchedEmployee: matchedEmpLabel,
      message: matchedEmpLabel
        ? `✅ Face Matched: ${matchedEmpLabel} — Punched In at ${now} with GPS!`
        : 'Punched in with Face & Geolocation successfully!'
    };
  } else {
    if (existing.length === 0) {
      throw new AppError(
        matchedEmpLabel
          ? `No punch-in record found today for ${matchedEmpLabel}. Please Punch In first.`
          : 'No punch-in record found for today. Please Punch In first.',
        400
      );
    }
    const record = existing[0];
    if (record.check_out) {
      throw new AppError(
        matchedEmpLabel
          ? `${matchedEmpLabel} has already punched out for today at ${record.check_out}.`
          : 'Already punched out for today.',
        400
      );
    }

    const checkInMoment = moment.tz(`${today} ${record.check_in}`, 'YYYY-MM-DD HH:mm:ss', TZ);
    const checkOutMoment = moment.tz(`${today} ${now}`, 'YYYY-MM-DD HH:mm:ss', TZ);
    const duration = moment.duration(checkOutMoment.diff(checkInMoment));
    const workHours = Math.max(0.01, duration.asHours()).toFixed(2);
    const hoursNum = Number(workHours);

    let newStatus = 'present';
    if (hoursNum < 4) {
      newStatus = 'absent';
    } else if (hoursNum < 7.5) {
      newStatus = 'half_day';
    }
    const overtimeHours = hoursNum > 8 ? (hoursNum - 8).toFixed(2) : 0;
    const locText = data.address
      ? `📍 ${data.address}`
      : (record.remarks || `📍 ${Number(latitude).toFixed(5)}, ${Number(longitude).toFixed(5)}`);

    const { rows } = await db.query(
      `UPDATE attendance
       SET check_out = $1, work_hours = $2, overtime_hours = $3, status = $4,
           check_out_lat = $5, check_out_lng = $6, check_out_accuracy = $7,
           check_out_distance_m = $8, check_out_photo = $9, check_out_face_score = $10,
           remarks = $11, updated_by = $12, updated_at = NOW()
       WHERE id = $13
       RETURNING *`,
      [
        now, workHours, overtimeHours, newStatus,
        latitude, longitude, accuracy || null, distanceM,
        photoData || null, faceScore, locText, user.id, record.id
      ]
    );
    return {
      action: 'punch_out',
      record: rows[0],
      distanceM,
      faceScore,
      matchedEmployee: matchedEmpLabel,
      message: matchedEmpLabel
        ? `👋 Face Matched: ${matchedEmpLabel} — Punched Out at ${now} (${workHours}h • Status: ${newStatus.toUpperCase()})!`
        : `Punched out with Face & Geolocation (${workHours}h • Status: ${newStatus.toUpperCase()})!`
    };
  }
};

/**
 * Returns branch-scoped employees with their face enrolment status and today's attendance.
 * Strictly enforces that a Branch Admin only gets employees in their own branch_id.
 */
exports.getBranchEmployeesForFaceAttendance = async (user, query = {}) => {
  const role = normalizeRole(user.role);
  const { today } = getCurrentDateAndTime(query);

  const values = [today];
  const conditions = ['e.deleted_at IS NULL', "e.status = 'active'"];

  if (isBranchAdmin(role)) {
    if (user.id) {
      values.push(user.id);
      conditions.push(`e.created_by = $${values.length}`);
    } else if (user.branch_id) {
      values.push(user.branch_id);
      conditions.push(`e.branch_id = $${values.length}`);
    } else {
      throw new AppError('Branch Admin has no assigned branch.', 400);
    }
  } else if (isCompanyAdmin(role) || !isSuperAdmin(role)) {
    if (user.company_id) {
      values.push(user.company_id);
      conditions.push(`e.company_id = $${values.length}`);
    }
    if (query.branchId) {
      values.push(query.branchId);
      conditions.push(`e.branch_id = $${values.length}`);
    }
  } else {
    if (query.companyId) {
      values.push(query.companyId);
      conditions.push(`e.company_id = $${values.length}`);
    }
    if (query.branchId) {
      values.push(query.branchId);
      conditions.push(`e.branch_id = $${values.length}`);
    }
  }

  const sql = `
    SELECT
      e.id,
      e.employee_code,
      e.first_name,
      e.last_name,
      e.company_id,
      e.branch_id,
      d.name AS department_name,
      des.title AS designation_title,
      b.branch_name,
      ft.id AS face_template_id,
      ft.descriptor AS face_descriptor,
      ft.photo_data AS face_photo,
      ft.updated_at AS face_enrolled_at,
      att.id AS attendance_id,
      att.status AS attendance_status,
      att.check_in,
      att.check_out,
      att.work_hours,
      att.punch_method
    FROM employees e
    LEFT JOIN departments d ON e.department_id = d.id
    LEFT JOIN designations des ON e.designation_id = des.id
    LEFT JOIN branches b ON e.branch_id = b.id
    LEFT JOIN employee_face_templates ft ON ft.employee_id = e.id AND ft.status = 'approved'
    LEFT JOIN attendance att ON att.employee_id = e.id AND att.date = $1 AND att.deleted_at IS NULL
    WHERE ${conditions.join(' AND ')}
    ORDER BY e.employee_code ASC
  `;

  const { rows } = await db.query(sql, values);

  return rows.map((r) => ({
    id: r.id,
    employee_code: r.employee_code,
    employeeCode: r.employee_code,
    first_name: r.first_name,
    firstName: r.first_name,
    last_name: r.last_name,
    lastName: r.last_name,
    fullName: `${r.first_name} ${r.last_name}`.trim(),
    companyId: r.company_id,
    branchId: r.branch_id,
    branch_name: r.branch_name || 'Main Branch',
    branchName: r.branch_name || 'Main Branch',
    department_name: r.department_name || 'General',
    departmentName: r.department_name || 'General',
    designation_title: r.designation_title || 'Staff',
    designationTitle: r.designation_title || 'Staff',
    is_face_enrolled: !!r.face_template_id,
    hasFaceEnrolled: !!r.face_template_id,
    face_template_id: r.face_template_id || null,
    face_id_code: r.face_template_id
      ? `FID-${String(r.face_template_id).substring(0, 8).toUpperCase()}`
      : null,
    face_photo_url: r.face_photo || null,
    facePhoto: r.face_photo || null,
    face_descriptor: r.face_descriptor || null,
    faceDescriptor: r.face_descriptor || null,
    enrolled_at: r.face_enrolled_at || null,
    faceEnrolledAt: r.face_enrolled_at || null,
    today_attendance_id: r.attendance_id || null,
    attendanceId: r.attendance_id || null,
    today_status: r.attendance_status || null,
    attendanceStatus: r.attendance_status || null,
    today_check_in: r.check_in || null,
    checkIn: r.check_in || null,
    today_check_out: r.check_out || null,
    checkOut: r.check_out || null,
    workHours: r.work_hours || null,
    punchMethod: r.punch_method || null
  }));
};

exports.enrolEmployeeFaceByAdmin = async (user, targetEmployeeId, data) => {
  const role = normalizeRole(user.role);
  const descriptor = parseDescriptor(data.descriptor);
  if (!descriptor) {
    throw new AppError('Valid 128-point face descriptor is required.', 400);
  }

  const empRes = await db.query(
    'SELECT id, employee_code, first_name, last_name, company_id, branch_id FROM employees WHERE id = $1 AND deleted_at IS NULL',
    [targetEmployeeId]
  );
  if (empRes.rows.length === 0) {
    throw new AppError('Employee not found', 404);
  }
  const emp = empRes.rows[0];

  if (isBranchAdmin(role) && user.branch_id && emp.branch_id !== user.branch_id) {
    throw new AppError('You can only register faces for employees in your own branch.', 403);
  }
  if (isCompanyAdmin(role) && user.company_id && emp.company_id !== user.company_id) {
    throw new AppError('You can only register faces for employees in your own company.', 403);
  }

  const photo = data.photoData || data.photoDataUrl || null;
  const { rows } = await db.query(
    `INSERT INTO employee_face_templates (employee_id, company_id, branch_id, descriptor, photo_data, status, enrolled_by, consent_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, 'approved', $6, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
     ON CONFLICT (employee_id) DO UPDATE SET
       descriptor = EXCLUDED.descriptor,
       photo_data = COALESCE(EXCLUDED.photo_data, employee_face_templates.photo_data),
       status = 'approved',
       enrolled_by = EXCLUDED.enrolled_by,
       updated_at = CURRENT_TIMESTAMP
     RETURNING id, employee_id, photo_data, status, updated_at`,
    [emp.id, emp.company_id, emp.branch_id, JSON.stringify(descriptor), photo, user.id]
  );

  return {
    ...rows[0],
    face_id_code: `FID-${String(rows[0].id).substring(0, 8).toUpperCase()}`,
    employeeCode: emp.employee_code,
    fullName: `${emp.first_name} ${emp.last_name}`.trim()
  };
};

exports.deleteEmployeeFaceByAdmin = async (user, targetEmployeeId) => {
  const role = normalizeRole(user.role);
  const empRes = await db.query(
    'SELECT id, company_id, branch_id FROM employees WHERE id = $1 AND deleted_at IS NULL',
    [targetEmployeeId]
  );
  if (empRes.rows.length === 0) {
    throw new AppError('Employee not found', 404);
  }
  const emp = empRes.rows[0];

  if (isBranchAdmin(role) && user.branch_id && emp.branch_id !== user.branch_id) {
    throw new AppError('Forbidden: employee belongs to another branch.', 403);
  }

  await db.query('DELETE FROM employee_face_templates WHERE employee_id = $1', [targetEmployeeId]);
  return { employeeId: targetEmployeeId };
};

/**
 * 1-to-N Live Kiosk / Mobile Camera Face Scan Punch:
 * Identifies which employee in the Branch Admin's branch is standing in front of the camera
 * and automatically marks their Punch In or Punch Out with GPS location!
 */
exports.kioskIdentifyAndPunch = async (user, data) => {
  const role = normalizeRole(user.role);
  const descriptor = parseDescriptor(data.descriptor);
  if (!descriptor) {
    throw new AppError('Valid face descriptor is required.', 400);
  }

  const { latitude, longitude, accuracy } = data;
  const photoData = data.photoData || data.photoDataUrl || null;
  const punchMode = (data.punchMode || data.action || 'auto').toString().toLowerCase();

  let distanceM = 0;
  if (Number.isFinite(Number(latitude)) && Number.isFinite(Number(longitude)) && (Number(latitude) !== 0 || Number(longitude) !== 0)) {
    const geoCheck = await verifyLocationAgainstGeofence(
      user.company_id,
      user.branch_id,
      latitude,
      longitude,
      accuracy,
      true
    );
    distanceM = geoCheck.distanceM;
  }

  // Load enrolled face templates strictly scoped to the Admin's branch/company
  const params = [];
  const conds = ['e.deleted_at IS NULL', "e.status = 'active'", "ft.status = 'approved'"];

  if (isBranchAdmin(role) && user.branch_id) {
    params.push(user.branch_id);
    conds.push(`e.branch_id = $${params.length}`);
  } else if (!isSuperAdmin(role) && user.company_id) {
    params.push(user.company_id);
    conds.push(`e.company_id = $${params.length}`);
  }

  const { rows: candidates } = await db.query(
    `SELECT e.id, e.employee_code, e.first_name, e.last_name, e.company_id, e.branch_id,
            d.name AS department_name, ft.id AS face_template_id, ft.descriptor, ft.photo_data
     FROM employee_face_templates ft
     JOIN employees e ON ft.employee_id = e.id
     LEFT JOIN departments d ON e.department_id = d.id
     WHERE ${conds.join(' AND ')}`,
    params
  );

  if (candidates.length === 0) {
    throw new AppError('No employees have registered faces in this branch yet. Please register employee faces first in the "Enrol Employee Faces" tab.', 400);
  }

  let bestMatch = null;
  let minDistance = Infinity;
  let secondBestDistance = Infinity;

  for (const cand of candidates) {
    const candDesc = parseDescriptor(cand.descriptor);
    const dist = euclideanDistance(descriptor, candDesc);
    if (dist < minDistance) {
      secondBestDistance = minDistance;
      minDistance = dist;
      bestMatch = cand;
    } else if (dist < secondBestDistance) {
      secondBestDistance = dist;
    }
  }

  if (!bestMatch || minDistance > FACE_MATCH_THRESHOLD) {
    throw new AppError('Face not recognized among registered branch employees. Please ensure good lighting or register this employee first.', 404);
  }

  const faceScore = Number(Math.max(0, 1 - minDistance).toFixed(4));
  const confidence = Math.round(faceScore * 100);
  const { today, now } = getCurrentDateAndTime(data);

  const { rows: existingAtt } = await db.query(
    'SELECT * FROM attendance WHERE employee_id = $1 AND date = $2 AND deleted_at IS NULL',
    [bestMatch.id, today]
  );

  const empSummary = {
    id: bestMatch.id,
    employee_code: bestMatch.employee_code,
    employeeCode: bestMatch.employee_code,
    first_name: bestMatch.first_name,
    firstName: bestMatch.first_name,
    last_name: bestMatch.last_name,
    lastName: bestMatch.last_name,
    fullName: `${bestMatch.first_name} ${bestMatch.last_name}`.trim(),
    department_name: bestMatch.department_name || 'General',
    departmentName: bestMatch.department_name || 'General',
    face_id_code: `FID-${String(bestMatch.face_template_id).substring(0, 8).toUpperCase()}`,
    facePhoto: bestMatch.photo_data,
    faceScore,
    confidence,
    distanceM
  };

  const locText = data.address
    ? `📍 ${data.address}`
    : (latitude && longitude ? `📍 ${Number(latitude).toFixed(5)}, ${Number(longitude).toFixed(5)}` : '📍 Face Kiosk Verified');

  // Determine whether to Punch In or Punch Out
  if (existingAtt.length === 0) {
    if (punchMode === 'out') {
      throw new AppError(`${empSummary.fullName} (${empSummary.employeeCode}) has not punched in today yet.`, 400);
    }

    const { rows: inserted } = await db.query(
      `INSERT INTO attendance (
         employee_id, company_id, branch_id, date, status, check_in, is_reviewed,
         check_in_lat, check_in_lng, check_in_accuracy, check_in_distance_m,
         check_in_photo, check_in_face_score, punch_method, remarks, marked_by, created_by, updated_by
       )
       VALUES ($1, $2, $3, $4, 'present', $5, false, $6, $7, $8, $9, $10, $11, 'kiosk_face_scan', $12, $13, $13, $13)
       RETURNING *`,
      [
        bestMatch.id, bestMatch.company_id, bestMatch.branch_id, today, now,
        latitude, longitude, accuracy || null, distanceM,
        photoData || null, faceScore, locText, user.id
      ]
    );

    return {
      action: 'IN',
      alreadyMarked: false,
      confidence,
      message: `✅ ${empSummary.fullName} (${empSummary.employeeCode}) — Punched In at ${now}`,
      employee: empSummary,
      record: inserted[0]
    };
  }

  const record = existingAtt[0];

  // STRICT RULE 1: If the employee has ALREADY completed both Punch In AND Punch Out today,
  // block any further Punch In or Punch Out for the rest of the day!
  if (record.check_out) {
    return {
      action: 'DONE',
      alreadyMarked: true,
      confidence,
      message: `⚠️ ${empSummary.fullName} (${empSummary.employeeCode}) has already completed Punch In (${record.check_in}) & Punch Out (${record.check_out}) for today!`,
      employee: empSummary,
      record
    };
  }

  const checkInMoment = moment.tz(`${today} ${record.check_in}`, 'YYYY-MM-DD HH:mm:ss', TZ);
  const nowMoment = moment.tz(`${today} ${now}`, 'YYYY-MM-DD HH:mm:ss', TZ);
  const secondsSinceCheckIn = moment.duration(nowMoment.diff(checkInMoment)).asSeconds();
  const minutesSinceCheckIn = secondsSinceCheckIn / 60;

  // STRICT RULE 2: If mode is "Only Punch In" ('in'), do NOT allow a second Punch In!
  if (punchMode === 'in') {
    return {
      action: 'ALREADY_IN',
      alreadyMarked: true,
      confidence,
      message: `⚠️ ${empSummary.fullName} (${empSummary.employeeCode}) is already Punched In today at ${record.check_in}!`,
      employee: empSummary,
      record
    };
  }

  // STRICT RULE 3: In "Smart Auto" ('auto') mode, prevent accidental immediate bounce (< 5s),
  // otherwise mark their single daily Punch Out!
  if (punchMode === 'auto' && secondsSinceCheckIn < 5) {
    return {
      action: 'ALREADY_IN',
      alreadyMarked: true,
      confidence,
      message: `ℹ️ ${empSummary.fullName} (${empSummary.employeeCode}) just Punched In at ${record.check_in}`,
      employee: empSummary,
      record
    };
  }

  // Otherwise mark Punch Out!
  const workHours = Math.max(0.01, minutesSinceCheckIn / 60).toFixed(2);
  const hoursNum = Number(workHours);
  let newStatus = 'present';
  if (hoursNum < 4) {
    newStatus = 'absent';
  } else if (hoursNum < 7.5) {
    newStatus = 'half_day';
  }
  const overtimeHours = hoursNum > 8 ? (hoursNum - 8).toFixed(2) : 0;

  const { rows: updated } = await db.query(
    `UPDATE attendance
     SET check_out = $1, work_hours = $2, overtime_hours = $3, status = $4,
         check_out_lat = $5, check_out_lng = $6, check_out_accuracy = $7,
         check_out_distance_m = $8, check_out_photo = $9, check_out_face_score = $10,
         remarks = COALESCE($11, remarks), marked_by = $12, updated_by = $12, updated_at = NOW()
     WHERE id = $13
     RETURNING *`,
    [
      now, workHours, overtimeHours, newStatus,
      latitude, longitude, accuracy || null, distanceM,
      photoData || null, faceScore, locText, user.id, record.id
    ]
  );

  return {
    action: 'OUT',
    alreadyMarked: false,
    confidence,
    message: `👋 ${empSummary.fullName} (${empSummary.employeeCode}) — Punched Out at ${now} (${workHours}h • ${newStatus.toUpperCase()})`,
    employee: empSummary,
    record: updated[0]
  };
};

/**
 * Branch Admin Bulk Attendance after Admin Face Scan + Geolocation verification.
 * Strictly verifies that every selected employee belongs to the Branch Admin's branch!
 */
exports.adminBulkFacePunch = async (user, data) => {
  const role = normalizeRole(user.role);
  const {
    adminDescriptor: rawAdminDesc,
    employeeIds,
    status = 'present',
    latitude,
    longitude,
    accuracy
  } = data;
  const adminPhotoData = data.adminPhotoData || data.photoDataUrl || null;
  const rawPunchType = (data.punchType || data.action || 'in').toString().toLowerCase();
  const punchType = rawPunchType === 'out' ? 'out' : 'in';

  if (!Array.isArray(employeeIds) || employeeIds.length === 0) {
    throw new AppError('Please select at least one employee to mark bulk attendance.', 400);
  }

  const adminDescriptor = parseDescriptor(rawAdminDesc);
  if (!adminDescriptor) {
    throw new AppError('Admin face scan is required before marking bulk attendance.', 400);
  }

  // 1. Verify Admin's Geolocation against Branch Geofence
  const { distanceM } = await verifyLocationAgainstGeofence(
    user.company_id,
    user.branch_id,
    latitude,
    longitude,
    accuracy
  );

  // 2. Verify Admin's Face (or auto-enrol Admin's face on first scan)
  const adminEmpId = await ensureEmployeeForUser(user);
  const adminFaceRes = await db.query(
    'SELECT * FROM employee_face_templates WHERE employee_id = $1',
    [adminEmpId]
  );

  let adminFaceScore = 1;
  if (adminFaceRes.rows.length === 0) {
    // Auto-register the Admin's face on first bulk verification
    await exports.enrolSelfFace(user, { descriptor: adminDescriptor, photoData: adminPhotoData });
  } else {
    const storedAdminDesc = parseDescriptor(adminFaceRes.rows[0].descriptor);
    const dist = euclideanDistance(adminDescriptor, storedAdminDesc);
    if (dist > FACE_MATCH_THRESHOLD) {
      throw new AppError(
        `Admin face verification failed! Your scanned face did not match your registered Admin profile.`,
        403
      );
    }
    adminFaceScore = Number(Math.max(0, 1 - dist).toFixed(4));
  }

  // 3. Validate all selected employees belong to the Admin's branch/company
  const placeholders = employeeIds.map((_, i) => `$${i + 1}`).join(', ');
  const { rows: targetEmps } = await db.query(
    `SELECT id, employee_code, first_name, last_name, company_id, branch_id
     FROM employees
     WHERE id IN (${placeholders}) AND deleted_at IS NULL`,
    employeeIds
  );

  if (targetEmps.length === 0) {
    throw new AppError('No valid employees found for the selection.', 404);
  }

  for (const emp of targetEmps) {
    if (isBranchAdmin(role) && user.branch_id && emp.branch_id !== user.branch_id) {
      throw new AppError(
        `Unauthorized: Employee ${emp.employee_code} (${emp.first_name} ${emp.last_name}) does not belong to your branch.`,
        403
      );
    }
    if (isCompanyAdmin(role) && user.company_id && emp.company_id !== user.company_id) {
      throw new AppError(
        `Unauthorized: Employee ${emp.employee_code} does not belong to your company.`,
        403
      );
    }
  }

  const { today, now } = getCurrentDateAndTime(data);
  const locText = data.address
    ? `📍 ${data.address}`
    : (latitude && longitude ? `📍 ${Number(latitude).toFixed(5)}, ${Number(longitude).toFixed(5)}` : '📍 Admin Bulk Verified');
  const client = await db.pool.connect();
  const markedEmployees = [];

  try {
    await client.query('BEGIN');

    for (const emp of targetEmps) {
      if (punchType === 'in') {
        const { rows } = await client.query(
          `INSERT INTO attendance (
             employee_id, company_id, branch_id, date, status, check_in, is_reviewed,
             check_in_lat, check_in_lng, check_in_accuracy, check_in_distance_m,
             check_in_photo, check_in_face_score, punch_method, remarks, marked_by, created_by, updated_by
           )
           VALUES ($1, $2, $3, $4, $5, $6, true, $7, $8, $9, $10, $11, $12, 'admin_bulk_face', $13, $14, $14, $14)
           ON CONFLICT (employee_id, date) DO UPDATE SET
             status = EXCLUDED.status,
             check_in = COALESCE(attendance.check_in, EXCLUDED.check_in),
             check_in_lat = EXCLUDED.check_in_lat,
             check_in_lng = EXCLUDED.check_in_lng,
             check_in_accuracy = EXCLUDED.check_in_accuracy,
             check_in_distance_m = EXCLUDED.check_in_distance_m,
             check_in_photo = COALESCE(EXCLUDED.check_in_photo, attendance.check_in_photo),
             check_in_face_score = EXCLUDED.check_in_face_score,
             punch_method = 'admin_bulk_face',
             remarks = EXCLUDED.remarks,
             marked_by = EXCLUDED.marked_by,
             updated_by = EXCLUDED.updated_by,
             updated_at = CURRENT_TIMESTAMP,
             deleted_at = NULL
           RETURNING id, employee_id, date, status, check_in, check_out`,
          [
            emp.id, emp.company_id, emp.branch_id, today, status, now,
            latitude, longitude, accuracy || null, distanceM,
            adminPhotoData || null, adminFaceScore, locText, user.id
          ]
        );
        markedEmployees.push({ ...emp, attendance: rows[0] });
      } else {
        // Bulk Punch Out
        const existingRes = await client.query(
          'SELECT * FROM attendance WHERE employee_id = $1 AND date = $2 AND deleted_at IS NULL',
          [emp.id, today]
        );
        const checkInTime = existingRes.rows[0]?.check_in || '09:00:00';
        const checkInMoment = moment.tz(`${today} ${checkInTime}`, 'YYYY-MM-DD HH:mm:ss', TZ);
        const checkOutMoment = moment.tz(`${today} ${now}`, 'YYYY-MM-DD HH:mm:ss', TZ);
        const workHours = Math.max(0.01, moment.duration(checkOutMoment.diff(checkInMoment)).asHours()).toFixed(2);
        const hoursNum = Number(workHours);
        let outStatus = 'present';
        if (hoursNum < 4) {
          outStatus = 'absent';
        } else if (hoursNum < 7.5) {
          outStatus = 'half_day';
        }
        const overtimeHours = hoursNum > 8 ? (hoursNum - 8).toFixed(2) : 0;

        const { rows } = await client.query(
          `INSERT INTO attendance (
             employee_id, company_id, branch_id, date, status, check_in, check_out,
             work_hours, overtime_hours, is_reviewed,
             check_out_lat, check_out_lng, check_out_accuracy, check_out_distance_m,
             check_out_photo, check_out_face_score, punch_method, remarks, marked_by, created_by, updated_by
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, true, $10, $11, $12, $13, $14, $15, 'admin_bulk_face', $16, $17, $17, $17)
           ON CONFLICT (employee_id, date) DO UPDATE SET
             status = EXCLUDED.status,
             check_out = EXCLUDED.check_out,
             work_hours = EXCLUDED.work_hours,
             overtime_hours = EXCLUDED.overtime_hours,
             check_out_lat = EXCLUDED.check_out_lat,
             check_out_lng = EXCLUDED.check_out_lng,
             check_out_accuracy = EXCLUDED.check_out_accuracy,
             check_out_distance_m = EXCLUDED.check_out_distance_m,
             check_out_photo = EXCLUDED.check_out_photo,
             check_out_face_score = EXCLUDED.check_out_face_score,
             punch_method = 'admin_bulk_face',
             remarks = COALESCE(EXCLUDED.remarks, attendance.remarks),
             marked_by = EXCLUDED.marked_by,
             updated_by = EXCLUDED.updated_by,
             updated_at = CURRENT_TIMESTAMP,
             deleted_at = NULL
           RETURNING id, employee_id, date, status, check_in, check_out, work_hours`,
          [
            emp.id, emp.company_id, emp.branch_id, today, outStatus, checkInTime, now,
            workHours, overtimeHours,
            latitude, longitude, accuracy || null, distanceM,
            adminPhotoData || null, adminFaceScore, locText, user.id
          ]
        );
        markedEmployees.push({ ...emp, attendance: rows[0] });
      }
    }

    await client.query('COMMIT');
    return {
      markedCount: markedEmployees.length,
      date: today,
      time: now,
      punchType,
      distanceM,
      adminFaceScore,
      markedEmployees
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

exports.getGeofences = async (user) => {
  const role = normalizeRole(user.role);
  const params = [];
  const conds = ['1=1'];

  if (isBranchAdmin(role) && user.branch_id) {
    params.push(user.branch_id);
    conds.push(`(g.branch_id = $${params.length} OR g.branch_id IS NULL)`);
  } else if (!isSuperAdmin(role) && user.company_id) {
    params.push(user.company_id);
    conds.push(`(g.company_id = $${params.length} OR g.company_id IS NULL)`);
  }

  const { rows } = await db.query(
    `SELECT g.*, b.branch_name
     FROM geofences g
     LEFT JOIN branches b ON g.branch_id = b.id
     WHERE ${conds.join(' AND ')}
     ORDER BY g.created_at DESC`,
    params
  );
  return rows;
};

exports.saveGeofence = async (user, data) => {
  const { id, name, latitude, longitude, isActive = true } = data;
  const radiusM = data.radiusM ?? data.radius_m ?? 200;
  const branchId = data.branchId ?? data.branch_id;
  const lat = Number(latitude);
  const lng = Number(longitude);
  const rad = Math.max(20, Number(radiusM) || 200);

  if (!name || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw new AppError('Office name, valid latitude, and valid longitude are required.', 400);
  }

  const targetBranchId = branchId || user.branch_id || null;
  const targetCompanyId = user.company_id || null;

  if (id) {
    const { rows } = await db.query(
      `UPDATE geofences
       SET name = $1, latitude = $2, longitude = $3, radius_m = $4, is_active = $5, updated_at = CURRENT_TIMESTAMP
       WHERE id = $6
       RETURNING *`,
      [name.trim(), lat, lng, rad, isActive, id]
    );
    return rows[0];
  }

  const { rows } = await db.query(
    `INSERT INTO geofences (company_id, branch_id, name, latitude, longitude, radius_m, is_active, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`,
    [targetCompanyId, targetBranchId, name.trim(), lat, lng, rad, isActive, user.id]
  );
  return rows[0];
};

exports.deleteGeofence = async (user, id) => {
  await db.query('DELETE FROM geofences WHERE id = $1', [id]);
  return { id };
};

/**
 * Multi-Face Group Photo Identification & Attendance Punch:
 * Accepts an array of detected faces (each with its 128D descriptor and optional cropped face photo),
 * matches each detected face uniquely against enrolled employees in the Branch/Company,
 * and marks their individual attendance (Punch In or Punch Out) with GPS location & timestamp!
 */
exports.groupPhotoIdentifyAndPunch = async (user, data) => {
  const role = normalizeRole(user.role);
  const rawFaces = Array.isArray(data.faces) ? data.faces : [];
  if (rawFaces.length === 0) {
    throw new AppError('No faces detected in the group photo. Please capture or upload a clear group photo.', 400);
  }

  const { latitude, longitude, accuracy } = data;
  const punchMode = (data.punchMode || data.action || 'auto').toString().toLowerCase();
  const groupPhotoData = data.groupPhotoDataUrl || data.photoDataUrl || null;

  let distanceM = 0;
  if (Number.isFinite(Number(latitude)) && Number.isFinite(Number(longitude)) && (Number(latitude) !== 0 || Number(longitude) !== 0)) {
    const geoCheck = await verifyLocationAgainstGeofence(
      user.company_id,
      user.branch_id,
      latitude,
      longitude,
      accuracy,
      true
    );
    distanceM = geoCheck.distanceM;
  }

  // Load enrolled face templates scoped to the Admin's branch/company
  const params = [];
  const conds = ['e.deleted_at IS NULL', "e.status = 'active'", "ft.status = 'approved'"];

  if (isBranchAdmin(role) && user.branch_id) {
    params.push(user.branch_id);
    conds.push(`e.branch_id = $${params.length}`);
  } else if (!isSuperAdmin(role) && user.company_id) {
    params.push(user.company_id);
    conds.push(`e.company_id = $${params.length}`);
  }

  const { rows: candidates } = await db.query(
    `SELECT e.id, e.employee_code, e.first_name, e.last_name, e.company_id, e.branch_id,
            d.name AS department_name, ft.id AS face_template_id, ft.descriptor, ft.photo_data
     FROM employee_face_templates ft
     JOIN employees e ON ft.employee_id = e.id
     LEFT JOIN departments d ON e.department_id = d.id
     WHERE ${conds.join(' AND ')}`,
    params
  );

  if (candidates.length === 0) {
    throw new AppError('No employees have registered faces in this branch yet. Please register employee faces in the "Enrol Employee Faces" tab first.', 400);
  }

  const parsedCandidates = candidates.map((c) => ({
    ...c,
    parsedDesc: parseDescriptor(c.descriptor)
  })).filter((c) => !!c.parsedDesc);

  // Compute all pairwise distances between detected faces and enrolled candidates
  // Use a stricter threshold (0.50 = at least 50% similarity) for group photos so an unenrolled stranger
  // is never falsely matched to an enrolled employee at 42%!
  const GROUP_FACE_MATCH_THRESHOLD = 0.50;
  const pairs = [];
  rawFaces.forEach((faceObj, faceIndex) => {
    const desc = parseDescriptor(faceObj.descriptor || faceObj);
    if (!desc) return;
    parsedCandidates.forEach((cand) => {
      const dist = euclideanDistance(desc, cand.parsedDesc);
      if (dist <= GROUP_FACE_MATCH_THRESHOLD) {
        pairs.push({ faceIndex, cand, dist });
      }
    });
  });

  pairs.sort((a, b) => a.dist - b.dist);

  const matchedFaceIndices = new Set();
  const matchedCandidateIds = new Set();
  const faceMatches = new Map();

  for (const p of pairs) {
    if (matchedFaceIndices.has(p.faceIndex) || matchedCandidateIds.has(p.cand.id)) {
      continue;
    }
    matchedFaceIndices.add(p.faceIndex);
    matchedCandidateIds.add(p.cand.id);
    faceMatches.set(p.faceIndex, { cand: p.cand, dist: p.dist });
  }

  const { today, now } = getCurrentDateAndTime(data);
  const locText = data.address
    ? `📍 ${data.address} (Group Scan)`
    : (latitude && longitude ? `📍 ${Number(latitude).toFixed(5)}, ${Number(longitude).toFixed(5)} (Group Scan)` : '📍 Group Photo Face Verified');

  const results = [];
  let markedInCount = 0;
  let markedOutCount = 0;
  let alreadyMarkedCount = 0;
  let unrecognizedCount = 0;

  for (let i = 0; i < rawFaces.length; i++) {
    const faceObj = rawFaces[i];
    const facePhoto = faceObj.photoDataUrl || groupPhotoData || null;
    const box = faceObj.box || null;
    const match = faceMatches.get(i);

    if (!match) {
      unrecognizedCount++;
      results.push({
        faceIndex: i,
        matched: false,
        action: 'UNRECOGNIZED',
        confidence: 0,
        box,
        photoDataUrl: facePhoto,
        message: 'Unrecognized Face (Not enrolled)'
      });
      continue;
    }

    const bestMatch = match.cand;
    const faceScore = Number(Math.max(0, 1 - match.dist).toFixed(4));
    const confidence = Math.round(faceScore * 100);
    const fullName = `${bestMatch.first_name} ${bestMatch.last_name}`.trim();
    const faceIdCode = `FID-${String(bestMatch.face_template_id).substring(0, 8).toUpperCase()}`;

    const { rows: existingAtt } = await db.query(
      'SELECT * FROM attendance WHERE employee_id = $1 AND date = $2 AND deleted_at IS NULL',
      [bestMatch.id, today]
    );

    if (existingAtt.length === 0) {
      if (punchMode === 'out') {
        alreadyMarkedCount++;
        results.push({
          faceIndex: i,
          matched: true,
          employeeId: bestMatch.id,
          employeeCode: bestMatch.employee_code,
          employeeName: fullName,
          department: bestMatch.department_name || 'General',
          faceIdCode,
          action: 'NOT_IN_YET',
          alreadyMarked: true,
          confidence,
          box,
          photoDataUrl: facePhoto,
          message: `Not punched in today yet`
        });
        continue;
      }

      const { rows: inserted } = await db.query(
        `INSERT INTO attendance (
           employee_id, company_id, branch_id, date, status, check_in, is_reviewed,
           check_in_lat, check_in_lng, check_in_accuracy, check_in_distance_m,
           check_in_photo, check_in_face_score, punch_method, remarks, marked_by, created_by, updated_by
         )
         VALUES ($1, $2, $3, $4, 'present', $5, true, $6, $7, $8, $9, $10, $11, 'group_face_scan', $12, $13, $13, $13)
         RETURNING *`,
        [
          bestMatch.id, bestMatch.company_id, bestMatch.branch_id, today, now,
          latitude || null, longitude || null, accuracy || null, distanceM,
          facePhoto, faceScore, locText, user.id
        ]
      );

      markedInCount++;
      results.push({
        faceIndex: i,
        matched: true,
        employeeId: bestMatch.id,
        employeeCode: bestMatch.employee_code,
        employeeName: fullName,
        department: bestMatch.department_name || 'General',
        faceIdCode,
        action: 'IN',
        alreadyMarked: false,
        confidence,
        time: now,
        box,
        photoDataUrl: facePhoto,
        record: inserted[0],
        message: `Punched IN at ${now}`
      });
      continue;
    }

    const record = existingAtt[0];
    if (record.check_out) {
      alreadyMarkedCount++;
      results.push({
        faceIndex: i,
        matched: true,
        employeeId: bestMatch.id,
        employeeCode: bestMatch.employee_code,
        employeeName: fullName,
        department: bestMatch.department_name || 'General',
        faceIdCode,
        action: 'DONE',
        alreadyMarked: true,
        confidence,
        time: record.check_out,
        box,
        photoDataUrl: facePhoto,
        record,
        message: `Already IN (${record.check_in}) & OUT (${record.check_out})`
      });
      continue;
    }

    if (punchMode === 'in') {
      alreadyMarkedCount++;
      results.push({
        faceIndex: i,
        matched: true,
        employeeId: bestMatch.id,
        employeeCode: bestMatch.employee_code,
        employeeName: fullName,
        department: bestMatch.department_name || 'General',
        faceIdCode,
        action: 'ALREADY_IN',
        alreadyMarked: true,
        confidence,
        time: record.check_in,
        box,
        photoDataUrl: facePhoto,
        record,
        message: `Already Punched IN at ${record.check_in}`
      });
      continue;
    }

    // Punch OUT
    const checkInMoment = moment.tz(`${today} ${record.check_in}`, 'YYYY-MM-DD HH:mm:ss', TZ);
    const nowMoment = moment.tz(`${today} ${now}`, 'YYYY-MM-DD HH:mm:ss', TZ);
    const secondsSinceCheckIn = moment.duration(nowMoment.diff(checkInMoment)).asSeconds();

    if (punchMode === 'auto' && secondsSinceCheckIn < 60) {
      alreadyMarkedCount++;
      results.push({
        faceIndex: i,
        matched: true,
        employeeId: bestMatch.id,
        employeeCode: bestMatch.employee_code,
        employeeName: fullName,
        department: bestMatch.department_name || 'General',
        faceIdCode,
        action: 'ALREADY_IN',
        alreadyMarked: true,
        confidence,
        time: record.check_in,
        box,
        photoDataUrl: facePhoto,
        record,
        message: `Just Punched IN at ${record.check_in}`
      });
      continue;
    }

    const workHours = Math.max(0.01, secondsSinceCheckIn / 3600).toFixed(2);
    const hoursNum = Number(workHours);
    let newStatus = 'present';
    if (hoursNum < 4) {
      newStatus = 'absent';
    } else if (hoursNum < 7.5) {
      newStatus = 'half_day';
    }
    const overtimeHours = hoursNum > 8 ? (hoursNum - 8).toFixed(2) : 0;

    const { rows: updated } = await db.query(
      `UPDATE attendance
       SET check_out = $1, work_hours = $2, overtime_hours = $3, status = $4,
           check_out_lat = $5, check_out_lng = $6, check_out_accuracy = $7,
           check_out_distance_m = $8, check_out_photo = $9, check_out_face_score = $10,
           remarks = COALESCE($11, remarks), marked_by = $12, updated_by = $12, updated_at = NOW()
       WHERE id = $13
       RETURNING *`,
      [
        now, workHours, overtimeHours, newStatus,
        latitude || null, longitude || null, accuracy || null, distanceM,
        facePhoto, faceScore, locText, user.id, record.id
      ]
    );

    markedOutCount++;
    results.push({
      faceIndex: i,
      matched: true,
      employeeId: bestMatch.id,
      employeeCode: bestMatch.employee_code,
      employeeName: fullName,
      department: bestMatch.department_name || 'General',
      faceIdCode,
      action: 'OUT',
      alreadyMarked: false,
      confidence,
      time: now,
      box,
      photoDataUrl: facePhoto,
      record: updated[0],
      message: `Punched OUT at ${now} (${workHours}h)`
    });
  }

  const totalMatched = markedInCount + markedOutCount + alreadyMarkedCount;
  return {
    totalDetected: rawFaces.length,
    totalMatched,
    markedInCount,
    markedOutCount,
    alreadyMarkedCount,
    unrecognizedCount,
    date: today,
    time: now,
    results,
    message: `Group Scan Complete: ${rawFaces.length} faces detected • ${markedInCount} Punched IN • ${markedOutCount} Punched OUT${alreadyMarkedCount ? ` • ${alreadyMarkedCount} Already Marked` : ''}${unrecognizedCount ? ` • ${unrecognizedCount} Unrecognized` : ''}`
  };
};
