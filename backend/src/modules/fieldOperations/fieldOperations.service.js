const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const PDFDocument = require('pdfkit');
const XLSX = require('xlsx');
const moment = require('moment-timezone');
const {
  isSuperAdmin,
  isBranchAdmin,
  isCompanyAdmin,
  isTrackerAdmin,
  isIndependentReviewer,
  isInspector,
  normalizeRole,
} = require('../../utils/roleUtils');
const { encryptDescriptor, decryptDescriptor, euclideanDistance } = require('../../utils/faceCrypto');
const { ensureFaceAndSessionSchema, logFaceAttempt, clearActiveSession } = require('../../utils/faceLogs');
const sface = require('../faceAttendance/sface.service');

const TZ = process.env.TZ || 'Asia/Kolkata';

const REPORT_DIRECTORY = [
  { code: 'R01', name: 'Daily attendance and roster reconciliation', category: 'Attendance', sensitive: false },
  { code: 'R02', name: 'Missing starts and confirmed absences', category: 'Attendance', sensitive: false },
  { code: 'R03', name: 'Late starts and grace periods', category: 'Attendance', sensitive: false },
  { code: 'R04', name: 'Early checkout and missing stop receipts', category: 'Attendance', sensitive: false },
  { code: 'R05', name: 'Eight-hour work summary', category: 'Work Time', sensitive: false },
  { code: 'R06', name: 'Confirmed outside-street incidents', category: 'GPS & Alerts', sensitive: false },
  { code: 'R07', name: 'Signal loss and delayed updates', category: 'GPS & Alerts', sensitive: false },
  { code: 'R08', name: 'Shift movement history on demand', category: 'GPS & Alerts', sensitive: true },
  { code: 'R09', name: 'Supervisor workload and follow-up', category: 'Supervision', sensitive: false },
  { code: 'R10', name: 'Street staffing and observed coverage', category: 'Coverage', sensitive: false },
  { code: 'R11', name: 'Ward attendance and staffing', category: 'Coverage', sensitive: false },
  { code: 'R12', name: 'Zone workforce and staffing', category: 'Coverage', sensitive: false },
  { code: 'R13', name: 'Verification results by reason', category: 'Governance', sensitive: false },
  { code: 'R14', name: 'Exceptions for independent review', category: 'Governance', sensitive: false },
  { code: 'R15', name: 'Manual corrections and approvals', category: 'Governance', sensitive: false },
  { code: 'R16', name: 'Device approvals and revocations', category: 'Security', sensitive: false },
  { code: 'R17', name: 'Monthly attendance summary', category: 'Attendance', sensitive: false },
  { code: 'R18', name: 'Cleaning inspections and rework', category: 'Quality', sensitive: false },
];

const SCHEDULE_SLOTS = [
  { slot: 'start_plus_15', label: 'Start + 15 minutes', description: 'Flag missing starts. Separate approved leave and cases awaiting review from confirmed absence.' },
  { slot: 'close_plus_15', label: 'Close + 15 minutes', description: 'Generate preliminary attendance, street coverage, work-time and inspection reports for the shift.' },
  { slot: 'next_day_0600', label: 'Next day at 06:00 IST', description: 'Reconcile delayed records and corrections. Overnight shifts remain attached to their start date.' },
  { slot: 'weekly', label: 'Weekly Summary', description: 'Summarize supervisor follow-up, open exceptions, corrections and changes to approved devices.' },
  { slot: 'monthly', label: 'Monthly Summary', description: 'Summarize the previous month. Show approved attendance separately from unresolved records.' },
];

const getTodayIST = () => moment().tz(TZ).format('YYYY-MM-DD');

const getWeekdayShort = (ymd) => moment.tz(ymd, 'YYYY-MM-DD', TZ).format('ddd'); // Mon..Sun

function canManageAll(user) {
  const role = normalizeRole(user?.role);
  return isSuperAdmin(role) || isCompanyAdmin(role) || isTrackerAdmin(role) || Boolean(user?.has_tracker_admin_access);
}

function getCompFilter(user) {
  return isSuperAdmin(normalizeRole(user?.role)) ? null : (user?.company_id || null);
}

function getSupFilter(user) {
  const role = normalizeRole(user?.role);
  if (isBranchAdmin(role) && !canManageAll(user)) {
    return user.id;
  }
  return null;
}

// Compute live 6-state status for a session per PDF Page 6
function computeMapState(sess, hasActiveBreak, nowMs = Date.now()) {
  if (hasActiveBreak) return 'authorized_break';
  if (!sess) return 'device_offline';
  const lastPingMs = sess.last_ping_at ? new Date(sess.last_ping_at).getTime() : 0;
  const contactAgeSec = lastPingMs ? (nowMs - lastPingMs) / 1000 : 99999;
  if (contactAgeSec > 180) return 'device_offline';

  const lastRelMs = sess.last_reliable_gps_at ? new Date(sess.last_reliable_gps_at).getTime() : lastPingMs;
  const relAgeSec = lastRelMs ? (nowMs - lastRelMs) / 1000 : 99999;
  if (relAgeSec > 180) return 'gps_unavailable';

  if (sess.gps_state === 'checking_location' || sess.current_zone_status === 'checking') {
    return 'checking_location';
  }
  if (sess.gps_state === 'outside' || sess.current_zone_status === 'outside') {
    return 'outside';
  }
  return 'inside';
}

// Compute mutually exclusive 5-category work-time summary (PDF Page 8)
async function computeShiftSummary(employeeId, workDate) {
  const targetDate = workDate || getTodayIST();
  const [attRes, sessRes, breaksRes, transRes, exitsRes, handoffRes, logsRes] = await Promise.all([
    db.query(
      `SELECT * FROM attendance WHERE employee_id = $1 AND date = $2::date AND deleted_at IS NULL LIMIT 1`,
      [employeeId, targetDate]
    ),
    db.query(
      `SELECT * FROM work_area_tracking_sessions
       WHERE employee_id = $1 AND tracking_date = $2::date
       ORDER BY started_at ASC LIMIT 1`,
      [employeeId, targetDate]
    ),
    db.query(
      `SELECT * FROM employee_breaks WHERE employee_id = $1 AND started_at::date = $2::date`,
      [employeeId, targetDate]
    ),
    db.query(
      `SELECT * FROM street_transfers WHERE employee_id = $1 AND effective_at::date = $2::date`,
      [employeeId, targetDate]
    ),
    db.query(
      `SELECT * FROM work_area_exits WHERE employee_id = $1 AND exit_date = $2::date AND is_confirmed = true`,
      [employeeId, targetDate]
    ),
    db.query(
      `SELECT * FROM attendance_handoffs WHERE employee_id = $1 AND work_date = $2::date ORDER BY confirmed_at ASC LIMIT 1`,
      [employeeId, targetDate]
    ),
    db.query(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE is_reliable = false)::int AS unreliable,
              COUNT(*) FILTER (WHERE is_delayed_sync = true)::int AS delayed_count
       FROM employee_location_logs
       WHERE employee_id = $1 AND recorded_at::date = $2::date`,
      [employeeId, targetDate]
    ),
  ]);

  const att = attRes.rows[0] || null;
  const sess = sessRes.rows[0] || null;
  const handoff = handoffRes.rows[0] || null;
  const targetMinutes = Number(sess?.target_minutes || 480);

  // If explicit pre-calculated category totals exist on a finalized/seeded session, use them directly
  // so worked examples stay exact; otherwise compute from events so every minute is accounted for ONCE.
  const hasSeededBreakdown = sess && (
    Number(sess.inside_minutes || 0) +
    Number(sess.outside_minutes || 0) +
    Number(sess.break_minutes || 0) +
    Number(sess.transfer_minutes || 0) +
    Number(sess.unknown_minutes || 0) > 0
  );

  let insideMinutes = 0;
  let outsideMinutes = 0;
  let breakMinutes = 0;
  let transferMinutes = 0;
  let unknownMinutes = 0;
  let elapsedMinutes = 0;

  if (hasSeededBreakdown) {
    insideMinutes = Number(sess.inside_minutes || 0);
    outsideMinutes = Number(sess.outside_minutes || 0);
    breakMinutes = Number(sess.break_minutes || 0);
    transferMinutes = Number(sess.transfer_minutes || 0);
    unknownMinutes = Number(sess.unknown_minutes || 0);
    elapsedMinutes = insideMinutes + outsideMinutes + breakMinutes + transferMinutes + unknownMinutes;
  } else {
    if (sess?.started_at) {
      const startMs = new Date(sess.started_at).getTime();
      const endMs = sess.stopped_at ? new Date(sess.stopped_at).getTime() : Date.now();
      elapsedMinutes = Math.max(0, Math.round((endMs - startMs) / 60000));
    } else if (att?.check_in && att?.check_out) {
      const [sh, sm] = String(att.check_in).split(':').map(Number);
      const [eh, em] = String(att.check_out).split(':').map(Number);
      elapsedMinutes = Math.max(0, (eh * 60 + em) - (sh * 60 + sm));
    }

    breakMinutes = breaksRes.rows.reduce((sum, b) => {
      if (b.ended_at) return sum + Number(b.duration_minutes || 0);
      return sum + Math.max(0, Math.round((Date.now() - new Date(b.started_at).getTime()) / 60000));
    }, 0);

    transferMinutes = transRes.rows.reduce((sum, t) => {
      if (t.ended_at) return sum + Number(t.transfer_minutes || 0);
      return sum + Math.max(0, Math.round((Date.now() - new Date(t.effective_at).getTime()) / 60000));
    }, 0);

    outsideMinutes = exitsRes.rows.reduce((sum, ex) => sum + Number(ex.duration_minutes || 0), 0);

    const handoffGap = Number(handoff?.unverified_minutes || sess?.unverified_handoff_minutes || 0);
    const unreliableCount = Number(logsRes.rows[0]?.unreliable || 0);
    unknownMinutes = handoffGap + Math.max(0, Math.round(unreliableCount * 0.5));

    // Add unverified handoff gap to elapsed if attendance confirmed before GPS started
    if (handoff?.confirmed_at && sess?.started_at && new Date(handoff.confirmed_at) < new Date(sess.started_at)) {
      elapsedMinutes += handoffGap;
    }

    const accounted = outsideMinutes + breakMinutes + transferMinutes + unknownMinutes;
    insideMinutes = Math.max(0, elapsedMinutes - accounted);
    if (elapsedMinutes < accounted) {
      elapsedMinutes = accounted;
    }
  }

  const shortMinutes = Math.max(0, targetMinutes - insideMinutes);
  const overtimeMinutes = Math.max(0, insideMinutes - targetMinutes);

  return {
    employeeId,
    workDate: targetDate,
    checkIn: att?.check_in || null,
    checkOut: att?.check_out || null,
    checkinMethod: sess?.checkin_method || att?.verification_source || (handoff ? 'supervisor_scan' : 'self_face'),
    isManualCorrection: Boolean(att?.is_manual_correction),
    targetMinutes,
    elapsedMinutes,
    insideMinutes,
    outsideMinutes,
    breakMinutes,
    transferMinutes,
    unknownMinutes,
    shortMinutes,
    overtimeMinutes,
    unverifiedHandoffMinutes: Number(handoff?.unverified_minutes || sess?.unverified_handoff_minutes || 0),
    delayedSamplesCount: Number(logsRes.rows[0]?.delayed_count || 0),
    totalSamplesCount: Number(logsRes.rows[0]?.total || 0),
    wageDeductionApplied: false, // PDF Page 8: gap calls for review, NOT automatic wage deduction
    note: shortMinutes > 0
      ? `${targetMinutes} min target - ${insideMinutes} min inside = ${shortMinutes} min short. Calls for review; no automatic wage deduction.`
      : `Daily target met (${insideMinutes} / ${targetMinutes} min inside).`,
  };
}

// ─── Work Photos (Before & After with Live GPS) & Attendance Register ───────

let workPhotosReady = false;
async function ensureWorkPhotosTable() {
  if (workPhotosReady) return;
  await db.query(`
    CREATE TABLE IF NOT EXISTS work_photos (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      company_id UUID,
      employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      work_date DATE NOT NULL DEFAULT CURRENT_DATE,
      photo_type VARCHAR(25) NOT NULL, -- before_work, after_work
      photo_data TEXT NOT NULL,
      latitude DOUBLE PRECISION,
      longitude DOUBLE PRECISION,
      accuracy NUMERIC(10,2),
      address TEXT,
      notes TEXT,
      captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_wp_company_date ON work_photos(company_id, work_date);
    CREATE INDEX IF NOT EXISTS idx_wp_emp_date ON work_photos(employee_id, work_date);
  `);
  workPhotosReady = true;
}

exports.uploadWorkPhoto = async (user, { photoType, photoData, latitude, longitude, accuracy, address, notes }) => {
  await ensureWorkPhotosTable();
  if (!user.employee_id) throw new AppError('Employee profile required to upload work photos.', 400);
  if (!['before_work', 'after_work'].includes(photoType)) {
    throw new AppError('photoType must be before_work or after_work.', 400);
  }
  if (!photoData || typeof photoData !== 'string') {
    throw new AppError('Photo image is required.', 400);
  }
  if (photoData.length > 7_500_000) {
    throw new AppError('Photo is too large. Please capture a smaller image (under 5 MB).', 400);
  }

  const today = getTodayIST();
  const lat = latitude !== undefined && latitude !== null && Number.isFinite(Number(latitude)) ? Number(latitude) : null;
  const lng = longitude !== undefined && longitude !== null && Number.isFinite(Number(longitude)) ? Number(longitude) : null;
  const acc = accuracy !== undefined && accuracy !== null && Number.isFinite(Number(accuracy)) ? Number(accuracy) : null;
  const dispAddr = address || (lat !== null && lng !== null ? `${lat.toFixed(5)}, ${lng.toFixed(5)}` : null);

  const { rows } = await db.query(
    `INSERT INTO work_photos (company_id, employee_id, work_date, photo_type, photo_data, latitude, longitude, accuracy, address, notes, captured_at)
     VALUES ($1,$2,$3::date,$4,$5,$6,$7,$8,$9,$10,NOW())
     RETURNING id, employee_id, work_date, photo_type, photo_data, latitude, longitude, accuracy, address, notes, captured_at`,
    [user.company_id || null, user.employee_id, today, photoType, photoData, lat, lng, acc, dispAddr, notes || null]
  );

  // Also mirror into latest tracking session if one exists (keeps legacy screens in sync)
  try {
    if (photoType === 'before_work') {
      await db.query(
        `UPDATE work_area_tracking_sessions SET before_work_photo=$1, before_work_lat=$2, before_work_lng=$3, before_work_address=$4, before_work_at=NOW()
         WHERE id = (SELECT id FROM work_area_tracking_sessions WHERE employee_id=$5 ORDER BY started_at DESC LIMIT 1)`,
        [photoData, lat, lng, dispAddr, user.employee_id]
      );
    } else {
      await db.query(
        `UPDATE work_area_tracking_sessions SET after_work_photo=$1, after_work_lat=$2, after_work_lng=$3, after_work_address=$4, after_work_at=NOW()
         WHERE id = (SELECT id FROM work_area_tracking_sessions WHERE employee_id=$5 ORDER BY started_at DESC LIMIT 1)`,
        [photoData, lat, lng, dispAddr, user.employee_id]
      );
    }
  } catch (_) {}

  return rows[0];
};

exports.listMyWorkPhotos = async (user, { date } = {}) => {
  await ensureWorkPhotosTable();
  if (!user.employee_id) return [];
  const targetDate = date || getTodayIST();
  const { rows } = await db.query(
    `SELECT * FROM work_photos WHERE employee_id = $1 AND work_date = $2::date ORDER BY captured_at DESC`,
    [user.employee_id, targetDate]
  );
  return rows;
};

exports.listWorkPhotos = async (user, { date, employeeId, page, limit, search } = {}) => {
  await ensureWorkPhotosTable();
  const targetDate = date || getTodayIST();
  const q = String(search || '').trim().toLowerCase();
  const wantsPage = page !== undefined || limit !== undefined || q !== '';
  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const safeLimit = Math.min(200, Math.max(1, parseInt(limit, 10) || 25));
  const offset = (safePage - 1) * safeLimit;
  const searchLike = q ? `%${q}%` : null;

  const { rows } = await db.query(
    `SELECT wp.*,
            e.employee_code,
            TRIM(COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,'')) AS employee_name,
            COUNT(*) OVER()::int AS _total_count
     FROM work_photos wp
     JOIN employees e ON wp.employee_id = e.id
     WHERE ($1::uuid IS NULL OR e.company_id = $1)
       AND wp.work_date = $2::date
       AND ($3::uuid IS NULL OR wp.employee_id = $3)
       AND ($4::text IS NULL OR LOWER(COALESCE(e.employee_code,'') || ' ' || COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,'') || ' ' || COALESCE(wp.address,'')) LIKE $4)
       AND ($5::uuid IS NULL OR e.created_by = $5)
     ORDER BY wp.captured_at DESC
     LIMIT $6 OFFSET $7`,
    [getCompFilter(user), targetDate, employeeId || null, searchLike, getSupFilter(user), wantsPage ? safeLimit : 200, wantsPage ? offset : 0]
  );
  const total = rows[0]?._total_count || 0;
  const cleanRows = rows.map(({ _total_count, ...r }) => r);
  if (wantsPage) {
    return { items: cleanRows, total, page: safePage, limit: safeLimit, totalPages: Math.max(1, Math.ceil(total / safeLimit)) };
  }
  return cleanRows;
};

exports.getAttendanceRegister = async (user, { date, page, limit, search, status } = {}) => {
  await ensureWorkPhotosTable();
  await ensureFaceAndSessionSchema();
  const targetDate = date || getTodayIST();
  const wk = getWeekdayShort(targetDate);
  const comp = getCompFilter(user);
  const supId = canManageAll(user) ? null : user.id;

  // Admins see ALL company employees; Supervisors see their assigned team + before/after/punch-in face photos cleanly
  const { rows } = await db.query(
    `SELECT e.id AS employee_id, e.employee_code,
            TRIM(COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,'')) AS employee_name,
            e.contact_number,
            COALESCE(e.approval_status, 'approved') AS approval_status,
            (e.face_descriptor IS NOT NULL) AS has_face_descriptor,
            (SELECT f.captures->0->>'photoData' FROM face_enrollment_requests f WHERE f.employee_id = e.id AND f.status = 'approved' ORDER BY f.reviewed_at DESC NULLS LAST, f.created_at DESC LIMIT 1) AS registered_face_photo,
            (SELECT f.captures->0->>'photoData' FROM face_enrollment_requests f WHERE f.employee_id = e.id ORDER BY f.created_at DESC LIMIT 1) AS latest_face_photo,
            e.active_device_name,
            e.active_session_id IS NOT NULL AS has_active_session,
            TRIM(COALESCE(sup.first_name,'') || ' ' || COALESCE(sup.last_name,'')) AS supervisor_name,
            w.route_name AS street_name,
            z.name AS zone_name,
            wd.name AS ward_name,
            r.is_leave,
            r.work_area_id,
            a.id AS attendance_id,
            COALESCE(a.status::text, CASE WHEN r.is_leave THEN 'on_leave' ELSE 'absent' END) AS attendance_status,
            a.check_in, a.check_out, a.work_hours,
            a.check_in_photo, a.check_in_lat, a.check_in_lng, a.check_in_address,
            a.check_out_photo, a.check_out_lat, a.check_out_lng, a.check_out_address,
            COALESCE(a.verification_source, '—') AS verification_source,
            COALESCE(a.is_manual_correction, false) AS is_manual_correction,
            a.remarks,
            (SELECT f.status FROM face_enrollment_requests f WHERE f.employee_id = e.id ORDER BY f.created_at DESC LIMIT 1) AS face_status,
            (SELECT COUNT(*)::int FROM face_attendance_logs fl
              WHERE fl.employee_id = e.id
                AND (fl.attempted_at AT TIME ZONE 'Asia/Kolkata')::date = $1::date
                AND fl.status <> 'success') AS failed_face_attempts_today,
            s.status AS session_status,
            s.gps_state,
            s.last_lat, s.last_lng, s.last_ping_at,
            bp.id AS before_photo_id, bp.photo_data AS before_photo_data, bp.latitude AS before_lat, bp.longitude AS before_lng, bp.address AS before_address, bp.captured_at AS before_captured_at,
            ap.id AS after_photo_id, ap.photo_data AS after_photo_data, ap.latitude AS after_lat, ap.longitude AS after_lng, ap.address AS after_address, ap.captured_at AS after_captured_at
     FROM employees e
     LEFT JOIN users sup ON e.created_by = sup.id
     LEFT JOIN LATERAL (
       SELECT * FROM street_rosters sr
       WHERE sr.employee_id = e.id AND sr.start_date <= $1::date AND (sr.end_date IS NULL OR sr.end_date >= $1::date)
         AND (sr.weekdays IS NULL OR array_length(sr.weekdays,1) IS NULL OR $2 = ANY(sr.weekdays))
       ORDER BY CASE WHEN sr.roster_type='temporary' THEN 0 ELSE 1 END LIMIT 1
     ) r ON true
     LEFT JOIN employee_work_areas w ON r.work_area_id = w.id
     LEFT JOIN street_zones z ON r.zone_id = z.id
     LEFT JOIN street_wards wd ON r.ward_id = wd.id
     LEFT JOIN attendance a ON a.employee_id = e.id AND a.date = $1::date AND a.deleted_at IS NULL
     LEFT JOIN LATERAL (
       SELECT * FROM work_area_tracking_sessions ws WHERE ws.employee_id = e.id AND ws.tracking_date = $1::date ORDER BY ws.started_at DESC LIMIT 1
     ) s ON true
     LEFT JOIN LATERAL (
       SELECT * FROM work_photos wp WHERE wp.employee_id = e.id AND wp.work_date = $1::date AND wp.photo_type = 'before_work' ORDER BY wp.captured_at DESC LIMIT 1
     ) bp ON true
     LEFT JOIN LATERAL (
       SELECT * FROM work_photos wp WHERE wp.employee_id = e.id AND wp.work_date = $1::date AND wp.photo_type = 'after_work' ORDER BY wp.captured_at DESC LIMIT 1
     ) ap ON true
     WHERE e.deleted_at IS NULL
       AND ($3::uuid IS NULL OR e.company_id = $3)
       AND ($4::uuid IS NULL OR r.supervisor_id = $4 OR e.created_by = $4)
     ORDER BY e.employee_code ASC`,
    [targetDate, wk, comp, supId]
  );

  const summary = {
    date: targetDate,
    total: rows.length,
    present: rows.filter((r) => ['present', 'late', 'half_day'].includes(String(r.attendance_status || '').toLowerCase())).length,
    absent: rows.filter((r) => String(r.attendance_status || '').toLowerCase() === 'absent').length,
    onLeave: rows.filter((r) => String(r.attendance_status || '').toLowerCase() === 'on_leave').length,
    beforePhotos: rows.filter((r) => Boolean(r.before_photo_id)).length,
    afterPhotos: rows.filter((r) => Boolean(r.after_photo_id)).length,
    failedFaceAttempts: rows.reduce((acc, r) => acc + Number(r.failed_face_attempts_today || 0), 0),
    faceRegistered: rows.filter((r) => Boolean(r.has_face_descriptor)).length,
    faceNotRegistered: rows.filter((r) => !r.has_face_descriptor).length,
  };

  // Optional server-side filter & pagination (handles 3,000+ employees smoothly!)
  let filtered = rows;
  const q = String(search || '').trim().toLowerCase();
  if (q) {
    filtered = filtered.filter((r) =>
      `${r.employee_code || ''} ${r.employee_name || ''} ${r.supervisor_name || ''} ${r.street_name || ''} ${r.zone_name || ''} ${r.ward_name || ''} ${r.contact_number || ''}`
        .toLowerCase()
        .includes(q)
    );
  }
  const st = String(status || '').trim().toLowerCase();
  if (st && st !== 'all') {
    if (st === 'face_registered') filtered = filtered.filter((r) => Boolean(r.has_face_descriptor));
    else if (st === 'face_missing') filtered = filtered.filter((r) => !r.has_face_descriptor);
    else filtered = filtered.filter((r) => String(r.attendance_status || '').toLowerCase() === st);
  }
  const total = filtered.length;
  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const safeLimit = limit ? Math.min(200, Math.max(1, parseInt(limit, 10) || 25)) : (total || 25);
  const pagedRows = limit ? filtered.slice((safePage - 1) * safeLimit, (safePage - 1) * safeLimit + safeLimit) : filtered;
  const pagination = {
    total,
    page: safePage,
    limit: safeLimit,
    totalPages: Math.max(1, Math.ceil(total / safeLimit)),
  };
  return { summary, rows: pagedRows, pagination };
};

exports.manageAttendance = async (user, { employeeId, date, action, remarks }) => {
  if (!employeeId) throw new AppError('employeeId is required.', 400);
  const targetDate = date || getTodayIST();
  const nowTime = moment().tz(TZ).format('HH:mm:ss');
  const empRes = await db.query(`SELECT id, branch_id FROM employees WHERE id = $1 AND deleted_at IS NULL`, [employeeId]);
  if (!empRes.rows[0]) throw new AppError('Employee not found.', 404);
  const branchId = empRes.rows[0].branch_id;

  if (action === 'mark_present') {
    const { rows } = await db.query(
      `INSERT INTO attendance (employee_id, branch_id, date, status, check_in, punch_method, verification_source, is_manual_correction, remarks, marked_by, created_by)
       VALUES ($1,$2,$3::date,'present',$4::time,'manual','manual_correction',true,$5,$6,$6)
       ON CONFLICT (employee_id, date) DO UPDATE
         SET status = 'present', check_in = COALESCE(attendance.check_in, EXCLUDED.check_in),
             is_manual_correction = true, verification_source = 'manual_correction',
             remarks = COALESCE($5, attendance.remarks), updated_by = $6, updated_at = NOW()
       RETURNING *`,
      [employeeId, branchId, targetDate, nowTime, remarks || 'Marked present by Admin/Supervisor', user.id]
    );
    return rows[0];
  }
  if (action === 'check_out') {
    const { rows } = await db.query(
      `UPDATE attendance
       SET check_out = $3::time,
           remarks = COALESCE($4, remarks),
           updated_by = $5,
           updated_at = NOW()
       WHERE employee_id = $1 AND date = $2::date
       RETURNING *`,
      [employeeId, targetDate, nowTime, remarks || 'Checked out by Admin/Supervisor', user.id]
    );
    if (!rows[0]) throw new AppError('Employee has not checked in yet for this date.', 400);
    // Immediately stop active live tracking & close open exit incidents when Admin/Supervisor manually punches out!
    await db.query(
      `UPDATE work_area_tracking_sessions
       SET status = 'stopped',
           stopped_at = COALESCE(stopped_at, NOW()),
           updated_at = NOW()
       WHERE employee_id = $1 AND status = 'active'`,
      [employeeId]
    ).catch(() => {});
    await db.query(
      `UPDATE work_area_exits
       SET return_time = COALESCE(return_time, NOW()),
           closure_reason = COALESCE(closure_reason, 'Stopped on manual check-out by Admin/Supervisor'),
           updated_at = NOW()
       WHERE employee_id = $1 AND return_time IS NULL`,
      [employeeId]
    ).catch(() => {});
    return rows[0];
  }
  if (action === 'mark_absent' || action === 'mark_leave') {
    const st = action === 'mark_leave' ? 'on_leave' : 'absent';
    const { rows } = await db.query(
      `INSERT INTO attendance (employee_id, branch_id, date, status, punch_method, verification_source, is_manual_correction, remarks, marked_by, created_by)
       VALUES ($1,$2,$3::date,$4::attendance_status,'manual','manual_correction',true,$5,$6,$6)
       ON CONFLICT (employee_id, date) DO UPDATE
         SET status = EXCLUDED.status, is_manual_correction = true,
             remarks = COALESCE($5, attendance.remarks), updated_by = $6, updated_at = NOW()
       RETURNING *`,
      [employeeId, branchId, targetDate, st, remarks || `Marked ${st} by Admin/Supervisor`, user.id]
    );
    // Stop active tracking if employee is marked absent or on leave
    await db.query(
      `UPDATE work_area_tracking_sessions
       SET status = 'stopped', stopped_at = COALESCE(stopped_at, NOW()), updated_at = NOW()
       WHERE employee_id = $1 AND status = 'active'`,
      [employeeId]
    ).catch(() => {});
    return rows[0];
  }
  throw new AppError('Invalid action. Use mark_present, check_out, mark_absent, or mark_leave.', 400);
};

// ─── Staff & Employee Creation (Admin / Dispatcher / HR) ─────────────────────

exports.listSupervisors = async (user) => {
  const { rows } = await db.query(
    `SELECT u.id, u.email, r.name AS role,
            TRIM(COALESCE(u.first_name,'') || ' ' || COALESCE(u.last_name,'')) AS full_name
     FROM users u
     JOIN roles r ON u.role_id = r.id
     WHERE u.deleted_at IS NULL AND u.is_active = true
       AND ($1::uuid IS NULL OR u.company_id = $1)
       AND UPPER(REPLACE(r.name,' ','_')) IN ('SUPERVISOR','BRANCH_ADMIN','TRACKER_ADMIN','ADMIN','COMPANY_ADMIN','SUPER_ADMIN')
     ORDER BY r.name ASC, u.first_name ASC`,
    [getCompFilter(user)]
  );
  return rows;
};

exports.listStaff = async (user, { page, limit, search, approvalStatus } = {}) => {
  const comp = getCompFilter(user);
  const supFilter = getSupFilter(user);
  const q = String(search || '').trim().toLowerCase();
  const ap = String(approvalStatus || '').trim().toLowerCase();
  const wantsPage = page !== undefined || limit !== undefined || q !== '' || (ap !== '' && ap !== 'all');
  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const safeLimit = Math.min(200, Math.max(1, parseInt(limit, 10) || 25));
  const offset = (safePage - 1) * safeLimit;
  const searchLike = q ? `%${q}%` : null;
  const apFilter = ap && ap !== 'all' ? ap : null;

  const { rows } = await db.query(
    `SELECT u.id AS user_id, u.email, u.first_name, u.last_name, u.is_active, r.name AS role,
            e.id AS employee_id, e.employee_code, e.contact_number,
            COALESCE(e.approval_status, 'approved') AS approval_status,
            e.approved_at, e.approval_note,
            TRIM(COALESCE(sup.first_name,'') || ' ' || COALESCE(sup.last_name,'')) AS supervisor_name,
            etc.username AS field_username,
            COUNT(*) OVER()::int AS _total_count
     FROM users u
     JOIN roles r ON u.role_id = r.id
     LEFT JOIN employees e ON e.user_id = u.id AND e.deleted_at IS NULL
     LEFT JOIN users sup ON e.created_by = sup.id
     LEFT JOIN employee_tracker_credentials etc ON etc.employee_id = e.id
     WHERE u.deleted_at IS NULL
       AND ($1::uuid IS NULL OR u.company_id = $1 OR e.company_id = $1)
       AND ($2::text IS NULL OR LOWER(COALESCE(e.employee_code,'') || ' ' || COALESCE(u.first_name,'') || ' ' || COALESCE(u.last_name,'') || ' ' || COALESCE(u.email,'') || ' ' || COALESCE(etc.username,'') || ' ' || COALESCE(e.contact_number,'') || ' ' || COALESCE(sup.first_name,'')) LIKE $2)
       AND ($3::text IS NULL OR COALESCE(e.approval_status, 'approved') = $3)
       AND ($4::uuid IS NULL OR e.created_by = $4)
     ORDER BY CASE WHEN COALESCE(e.approval_status, 'approved') = 'pending_approval' THEN 0 ELSE 1 END, u.created_at DESC
     LIMIT $5 OFFSET $6`,
    [comp, searchLike, apFilter, supFilter, wantsPage ? safeLimit : 5000, wantsPage ? offset : 0]
  );
  const total = rows[0]?._total_count || 0;
  const cleanRows = rows.map(({ _total_count, ...r }) => r);
  if (wantsPage) {
    return { items: cleanRows, total, page: safePage, limit: safeLimit, totalPages: Math.max(1, Math.ceil(total / safeLimit)) };
  }
  return cleanRows;
};

exports.approveOrRejectEmployee = async (user, employeeId, { decision, note }) => {
  if (!canManageAll(user)) {
    throw new AppError('Only Admin can approve or reject employees.', 403);
  }
  if (!['approved', 'rejected', 'pending_approval'].includes(decision)) {
    throw new AppError('Decision must be approved, rejected, or pending_approval.', 400);
  }
  const { rows } = await db.query(
    `UPDATE employees
     SET approval_status = $1::varchar,
         approved_by = $2,
         approved_at = NOW(),
         approval_note = $3,
         status = CASE WHEN $1::text = 'rejected' THEN 'terminated'::employee_status ELSE 'active'::employee_status END,
         updated_at = NOW()
     WHERE id = $4
     RETURNING id, employee_code, first_name, last_name, approval_status, approval_note`,
    [decision, user.id, note || (decision === 'approved' ? 'Approved by Admin' : 'Rejected by Admin'), employeeId]
  );
  if (!rows[0]) throw new AppError('Employee not found.', 404);
  // Enable/disable field login credential matching approval
  await db.query(
    `UPDATE employee_tracker_credentials SET is_active = $2 WHERE employee_id = $1`,
    [employeeId, decision === 'approved']
  ).catch(() => {});
  return rows[0];
};

exports.createStaff = async (user, body) => {
  if (!canManageAll(user)) {
    throw new AppError('Only Admin / Dispatcher / HR can create new employee or staff accounts.', 403);
  }
  const bcrypt = require('bcrypt');
  const {
    role = 'Employee',
    firstName,
    lastName = '',
    phone = '',
    email,
    employeeCode,
    username,
    password,
    supervisorId,
  } = body;

  if (!firstName || !String(firstName).trim()) throw new AppError('First name is required.', 400);
  if (!password || String(password).length < 6) throw new AppError('Password must be at least 6 characters.', 400);

  const compRes = user.company_id
    ? { rows: [{ id: user.company_id }] }
    : await db.query(`SELECT id FROM companies WHERE deleted_at IS NULL ORDER BY created_at ASC LIMIT 1`);
  const companyId = compRes.rows[0]?.id;
  if (!companyId) throw new AppError('No company found.', 400);

  const brRes = user.branch_id
    ? { rows: [{ id: user.branch_id }] }
    : await db.query(`SELECT id FROM branches WHERE company_id = $1 AND deleted_at IS NULL ORDER BY created_at ASC LIMIT 1`, [companyId]);
  const branchId = brRes.rows[0]?.id;

  const roleNorm = normalizeRole(role);
  const roleRes = await db.query(
    `SELECT id, name FROM roles WHERE UPPER(REPLACE(name,' ','_')) = $1 LIMIT 1`,
    [roleNorm]
  );
  if (!roleRes.rows[0]) throw new AppError(`Invalid role: ${role}`, 400);
  const roleRow = roleRes.rows[0];

  // Auto-generate employee code if blank
  let code = employeeCode && String(employeeCode).trim() ? String(employeeCode).trim().toUpperCase() : '';
  if (!code && roleNorm === 'EMPLOYEE') {
    const cntRes = await db.query(`SELECT COUNT(*)::int AS cnt FROM employees`);
    code = `SG${String((cntRes.rows[0]?.cnt || 0) + 1).padStart(3, '0')}`;
  }

  const finalEmail = (email && String(email).trim())
    ? String(email).trim().toLowerCase()
    : `${(code || firstName.trim().toLowerCase().replace(/[^a-z0-9]/g, '') + Date.now()).toLowerCase()}@siddhivinayak.local`;

  const dupEmail = await db.query(`SELECT id FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1`, [finalEmail]);
  if (dupEmail.rows[0]) throw new AppError(`Email "${finalEmail}" is already registered.`, 409);

  const pwdHash = await bcrypt.hash(String(password), 10);
  const userIns = await db.query(
    `INSERT INTO users (role_id, email, password_hash, first_name, last_name, company_id, branch_id, is_active)
     VALUES ($1,$2,$3,$4,$5,$6,$7,true) RETURNING id, email, first_name, last_name`,
    [roleRow.id, finalEmail, pwdHash, String(firstName).trim(), String(lastName || '').trim(), companyId, branchId || null]
  );
  const newUser = userIns.rows[0];

  let newEmployee = null;
  let fieldUsername = null;
  if (roleNorm === 'EMPLOYEE') {
    const deptRes = await db.query(`SELECT id FROM departments WHERE deleted_at IS NULL ORDER BY created_at ASC LIMIT 1`);
    const desigRes = await db.query(`SELECT id FROM designations WHERE deleted_at IS NULL ORDER BY created_at ASC LIMIT 1`);
    if (!deptRes.rows[0] || !desigRes.rows[0]) {
      throw new AppError('Default department/designation missing.', 400);
    }

    const empIns = await db.query(
      `INSERT INTO employees (user_id, employee_code, department_id, designation_id, first_name, last_name, contact_number, hire_date, status, approval_status, company_id, branch_id, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,CURRENT_DATE,'active','pending_approval',$8,$9,$10)
       RETURNING *`,
      [
        newUser.id, code, deptRes.rows[0].id, desigRes.rows[0].id,
        String(firstName).trim(), String(lastName || '').trim(),
        phone ? String(phone).trim() : null,
        companyId, branchId, supervisorId || user.id,
      ]
    );
    newEmployee = empIns.rows[0];

    fieldUsername = (username && String(username).trim() ? String(username).trim() : code).toLowerCase();
    await db.query(
      `INSERT INTO employee_tracker_credentials (employee_id, company_id, branch_id, username, password_hash, is_active, created_by)
       VALUES ($1,$2,$3,$4,$5,true,$6)
       ON CONFLICT (employee_id) DO UPDATE SET username = EXCLUDED.username, password_hash = EXCLUDED.password_hash, is_active = true`,
      [newEmployee.id, companyId, branchId || null, fieldUsername, pwdHash, user.id]
    );
  }

  return {
    user: newUser,
    role: roleRow.name,
    employee: newEmployee,
    fieldUsername,
    message: roleNorm === 'EMPLOYEE'
      ? `Employee ${code} added as PENDING ADMIN APPROVAL! Click Approve Employee to activate check-in/tracking. App login: "${fieldUsername}"`
      : `${roleRow.name} account created! Portal login: "${finalEmail}"`,
  };
};

// ─── Language Preference (EN / MR / HI) ─────────────────────────────────────

exports.getLanguagePreference = async (user) => {
  if (user.is_field_tracker) {
    return { language: 'en' };
  }
  const { rows } = await db.query(`SELECT preferred_language FROM users WHERE id = $1`, [user.id]);
  return { language: rows[0]?.preferred_language || 'en' };
};

exports.updateLanguagePreference = async (user, { language }) => {
  if (!['en', 'mr', 'hi'].includes(language)) {
    throw new AppError('Language must be en (English), mr (Marathi), or hi (Hindi).', 400);
  }
  if (!user.is_field_tracker) {
    await db.query(`UPDATE users SET preferred_language = $1 WHERE id = $2`, [language, user.id]);
  }
  return { language };
};

// ─── Zones, Wards & Street Register ─────────────────────────────────────────

exports.listZones = async (user) => {
  const { rows } = await db.query(
    `SELECT z.*,
            (SELECT COUNT(*)::int FROM street_wards w WHERE w.zone_id = z.id) AS ward_count,
            (SELECT COUNT(*)::int FROM employee_work_areas s WHERE s.zone_id = z.id AND s.is_active = true) AS street_count
     FROM street_zones z
     WHERE ($1::uuid IS NULL OR z.company_id = $1)
     ORDER BY z.name ASC`,
    [getCompFilter(user)]
  );
  return rows;
};

exports.createZone = async (user, { name, code, description }) => {
  if (!name) throw new AppError('Zone name is required.', 400);
  const { rows } = await db.query(
    `INSERT INTO street_zones (company_id, name, code, description, created_by)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [user.company_id, name.trim(), code || null, description || null, user.id]
  );
  return rows[0];
};

exports.listWards = async (user, zoneId) => {
  const { rows } = await db.query(
    `SELECT w.*, z.name AS zone_name,
            (SELECT COUNT(*)::int FROM employee_work_areas s WHERE s.ward_id = w.id AND s.is_active = true) AS street_count
     FROM street_wards w
     LEFT JOIN street_zones z ON w.zone_id = z.id
     WHERE ($1::uuid IS NULL OR w.company_id = $1)
       AND ($2::uuid IS NULL OR w.zone_id = $2)
     ORDER BY w.name ASC`,
    [getCompFilter(user), zoneId || null]
  );
  return rows;
};

exports.createWard = async (user, { zoneId, name, code, description }) => {
  if (!name) throw new AppError('Ward name is required.', 400);
  const { rows } = await db.query(
    `INSERT INTO street_wards (company_id, zone_id, name, code, description, created_by)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [user.company_id, zoneId || null, name.trim(), code || null, description || null, user.id]
  );
  return rows[0];
};

exports.listStreets = async (user, { zoneId, wardId } = {}) => {
  const { rows } = await db.query(
    `SELECT w.*, z.name AS zone_name, wd.name AS ward_name,
            TRIM(COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,'')) AS employee_name,
            e.employee_code
     FROM employee_work_areas w
     LEFT JOIN street_zones z ON w.zone_id = z.id
     LEFT JOIN street_wards wd ON w.ward_id = wd.id
     LEFT JOIN employees e ON w.employee_id = e.id
     WHERE ($1::uuid IS NULL OR w.company_id = $1)
       AND ($2::uuid IS NULL OR w.zone_id = $2)
       AND ($3::uuid IS NULL OR w.ward_id = $3)
     ORDER BY w.created_at DESC`,
    [getCompFilter(user), zoneId || null, wardId || null]
  );
  return rows;
};

exports.assignStreetMeta = async (user, workAreaId, { zoneId, wardId, segmentCode, shiftName }) => {
  const { rows } = await db.query(
    `UPDATE employee_work_areas
     SET zone_id = COALESCE($1, zone_id),
         ward_id = COALESCE($2, ward_id),
         segment_code = COALESCE($3, segment_code),
         shift_name = COALESCE($4, shift_name),
         updated_at = NOW()
     WHERE id = $5
     RETURNING *`,
    [zoneId || null, wardId || null, segmentCode || null, shiftName || null, workAreaId]
  );
  if (!rows[0]) throw new AppError('Street segment not found.', 404);
  return rows[0];
};

// ─── Roster Rules (Recurring / Temporary / Permanent + Publish) ──────────────

exports.listRosters = async (user, { date, employeeId } = {}) => {
  const role = normalizeRole(user.role);
  const targetDate = date || getTodayIST();
  const wk = getWeekdayShort(targetDate);
  const conds = [
    `(r.start_date <= $1::date AND (r.end_date IS NULL OR r.end_date >= $1::date))`,
    `(r.weekdays IS NULL OR array_length(r.weekdays, 1) IS NULL OR $2 = ANY(r.weekdays))`,
  ];
  const params = [targetDate, wk];

  const comp = getCompFilter(user);
  if (comp) {
    params.push(comp);
    conds.push(`r.company_id = $${params.length}`);
  }
  if (employeeId) {
    params.push(employeeId);
    conds.push(`r.employee_id = $${params.length}`);
  } else if (role === 'EMPLOYEE' && user.employee_id) {
    params.push(user.employee_id);
    conds.push(`r.employee_id = $${params.length}`);
  } else if (getSupFilter(user)) {
    params.push(user.id);
    conds.push(`(r.supervisor_id = $${params.length} OR e.created_by = $${params.length})`);
  }

  // Order temporary overrides ahead of recurring so the effective street for the day is clear
  const { rows } = await db.query(
    `SELECT r.*,
            e.employee_code,
            TRIM(COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,'')) AS employee_name,
            TRIM(COALESCE(sup.first_name,'') || ' ' || COALESCE(sup.last_name,'')) AS supervisor_name,
            w.route_name AS street_name,
            w.segment_code,
            w.radius_m,
            w.latitude,
            w.longitude,
            z.name AS zone_name,
            wd.name AS ward_name
     FROM street_rosters r
     JOIN employees e ON r.employee_id = e.id
     LEFT JOIN users sup ON r.supervisor_id = sup.id
     LEFT JOIN employee_work_areas w ON r.work_area_id = w.id
     LEFT JOIN street_zones z ON r.zone_id = z.id
     LEFT JOIN street_wards wd ON r.ward_id = wd.id
     WHERE ${conds.join(' AND ')}
     ORDER BY CASE WHEN r.roster_type = 'temporary' THEN 0 ELSE 1 END, r.created_at DESC`,
    params
  );
  return rows;
};

exports.createRoster = async (user, body) => {
  const {
    employeeId, supervisorId, workAreaId, zoneId, wardId,
    rosterType = 'recurring', startDate, endDate,
    shiftName = 'Morning', shiftStart = '08:00', shiftEnd = '16:30',
    weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    isLeave = false, isCancelled = false, isPublished = true, notes,
  } = body;
  const cleanUuid = (v) => (v && String(v).trim() !== '' ? String(v).trim() : null);
  const cleanDate = (v) => (v && String(v).trim() !== '' ? String(v).trim() : null);
  const safeEmpId = cleanUuid(employeeId);
  const safeStartDate = cleanDate(startDate);
  const safeEndDate = cleanDate(endDate);
  if (!safeEmpId || !safeStartDate) throw new AppError('employeeId and startDate are required.', 400);
  if (rosterType === 'temporary' && !safeEndDate) {
    throw new AppError('Temporary reassignment requires an end date so it expires back to the normal street.', 400);
  }
  const { rows } = await db.query(
    `INSERT INTO street_rosters
      (company_id, employee_id, supervisor_id, work_area_id, zone_id, ward_id,
       roster_type, start_date, end_date, shift_name, shift_start, shift_end,
       weekdays, is_leave, is_cancelled, is_published, published_at, published_by, status, notes, created_by)
     VALUES ($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::uuid,$6::uuid,$7,$8::date,$9::date,$10,$11,$12,$13,$14::boolean,$15::boolean,$16::boolean,
             CASE WHEN $16::boolean THEN NOW() ELSE NULL END,
             CASE WHEN $16::boolean THEN $18::uuid ELSE NULL END,
             CASE WHEN $16::boolean THEN 'published' ELSE 'draft' END, $17, $18::uuid)
     RETURNING *`,
    [
      user.company_id, safeEmpId, cleanUuid(supervisorId) || user.id,
      cleanUuid(workAreaId), cleanUuid(zoneId), cleanUuid(wardId),
      rosterType, safeStartDate, safeEndDate,
      shiftName || 'Morning', shiftStart || '08:00', shiftEnd || '16:30',
      Array.isArray(weekdays) && weekdays.length ? weekdays : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      Boolean(isLeave), Boolean(isCancelled), Boolean(isPublished),
      notes || null, user.id,
    ]
  );
  return rows[0];
};

exports.publishRosterDate = async (user, { date }) => {
  const targetDate = date || getTodayIST();
  const comp = getCompFilter(user);
  const { rows } = await db.query(
    `UPDATE street_rosters
     SET is_published = true, status = 'published', published_at = NOW(), published_by = $2::uuid, updated_at = NOW()
     WHERE ($1::uuid IS NULL OR company_id = $1)
       AND start_date <= $3::date AND (end_date IS NULL OR end_date >= $3::date)
     RETURNING id`,
    [comp, user.id, targetDate]
  );
  return { date: targetDate, publishedCount: rows.length };
};

// Previous assigned routes (yesterday / earlier dates) for effortless 1-click re-assignment
exports.listPreviousRoutes = async (user, { employeeId, beforeDate, page, limit, search } = {}) => {
  const refDate = beforeDate || getTodayIST();
  const comp = getCompFilter(user);
  const supId = canManageAll(user) ? null : user.id;

  const { rows } = await db.query(
    `WITH combined AS (
       SELECT r.id AS roster_id,
              r.employee_id,
              e.employee_code,
              TRIM(COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,'')) AS employee_name,
              r.work_area_id,
              w.route_name AS street_name,
              w.radius_m,
              w.route_type::text AS route_type,
              COALESCE(r.zone_id, w.zone_id) AS zone_id,
              z.name AS zone_name,
              COALESCE(r.ward_id, w.ward_id) AS ward_id,
              wd.name AS ward_name,
              COALESCE(r.supervisor_id, e.created_by) AS supervisor_id,
              r.shift_name::text AS shift_name,
              r.shift_start::text AS shift_start,
              r.shift_end::text AS shift_end,
              r.roster_type::text AS roster_type,
              r.start_date::date AS last_assigned_date,
              r.end_date::date AS end_date,
              0 AS src_priority,
              r.created_at::timestamptz AS sort_ts
       FROM street_rosters r
       JOIN employees e ON r.employee_id = e.id AND e.deleted_at IS NULL
       LEFT JOIN employee_work_areas w ON r.work_area_id = w.id
       LEFT JOIN street_zones z ON COALESCE(r.zone_id, w.zone_id) = z.id
       LEFT JOIN street_wards wd ON COALESCE(r.ward_id, w.ward_id) = wd.id
       WHERE ($1::uuid IS NULL OR r.company_id = $1::uuid)
         AND ($2::uuid IS NULL OR r.employee_id = $2::uuid)
         AND ($3::uuid IS NULL OR r.supervisor_id = $3::uuid OR e.created_by = $3::uuid)
         AND r.work_area_id IS NOT NULL
         AND r.start_date <= $4::date

       UNION ALL

       SELECT w.id AS roster_id,
              w.employee_id,
              e.employee_code,
              TRIM(COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,'')) AS employee_name,
              w.id AS work_area_id,
              w.route_name AS street_name,
              w.radius_m,
              w.route_type::text AS route_type,
              w.zone_id,
              z.name AS zone_name,
              w.ward_id,
              wd.name AS ward_name,
              e.created_by AS supervisor_id,
              COALESCE(w.shift_name, 'Morning Shift')::text AS shift_name,
              '07:00'::text AS shift_start,
              '15:00'::text AS shift_end,
              'recurring'::text AS roster_type,
              COALESCE(w.updated_at, w.created_at)::date AS last_assigned_date,
              NULL::date AS end_date,
              1 AS src_priority,
              COALESCE(w.updated_at, w.created_at)::timestamptz AS sort_ts
       FROM employee_work_areas w
       JOIN employees e ON w.employee_id = e.id AND e.deleted_at IS NULL
       LEFT JOIN street_zones z ON w.zone_id = z.id
       LEFT JOIN street_wards wd ON w.ward_id = wd.id
       WHERE ($1::uuid IS NULL OR COALESCE(w.company_id, e.company_id) = $1::uuid)
         AND ($2::uuid IS NULL OR w.employee_id = $2::uuid)
         AND ($3::uuid IS NULL OR e.created_by = $3::uuid)
         AND w.employee_id IS NOT NULL
     )
     SELECT DISTINCT ON (employee_id, work_area_id)
            roster_id, employee_id, employee_code, employee_name,
            work_area_id, street_name, radius_m, route_type,
            zone_id, zone_name, ward_id, ward_name, supervisor_id,
            shift_name, shift_start, shift_end, roster_type,
            last_assigned_date, end_date
     FROM combined
     ORDER BY employee_id, work_area_id, src_priority ASC, last_assigned_date DESC, sort_ts DESC`,
    [comp, employeeId || null, supId, refDate]
  );

  // Sort most recently assigned first
  rows.sort((a, b) => new Date(b.last_assigned_date).getTime() - new Date(a.last_assigned_date).getTime());
  const q = String(search || '').trim().toLowerCase();
  let filtered = rows;
  if (q) {
    filtered = rows.filter((r) =>
      `${r.employee_code || ''} ${r.employee_name || ''} ${r.street_name || ''} ${r.zone_name || ''} ${r.ward_name || ''}`
        .toLowerCase()
        .includes(q)
    );
  }
  if (page !== undefined || limit !== undefined || q !== '') {
    const safePage = Math.max(1, parseInt(page, 10) || 1);
    const safeLimit = Math.min(200, Math.max(1, parseInt(limit, 10) || 25));
    const total = filtered.length;
    const items = filtered.slice((safePage - 1) * safeLimit, (safePage - 1) * safeLimit + safeLimit);
    return { items, total, page: safePage, limit: safeLimit, totalPages: Math.max(1, Math.ceil(total / safeLimit)) };
  }
  return filtered;
};

exports.reassignPreviousRoute = async (user, { employeeId, workAreaId, targetDate, copyFromDate, copyAll = false } = {}) => {
  const destDate = targetDate || getTodayIST();
  const comp = getCompFilter(user);
  const supId = canManageAll(user) ? null : user.id;

  if (copyAll || copyFromDate) {
    const srcDate = copyFromDate || moment.tz(destDate, 'YYYY-MM-DD', TZ).subtract(1, 'day').format('YYYY-MM-DD');
    const wk = getWeekdayShort(srcDate);
    const { rows: srcRows } = await db.query(
      `SELECT DISTINCT ON (r.employee_id) r.*
       FROM street_rosters r
       JOIN employees e ON r.employee_id = e.id AND e.deleted_at IS NULL
       WHERE ($1::uuid IS NULL OR r.company_id = $1)
         AND ($2::uuid IS NULL OR r.supervisor_id = $2 OR e.created_by = $2)
         AND r.work_area_id IS NOT NULL
         AND r.start_date <= $3::date AND (r.end_date IS NULL OR r.end_date >= $3::date)
         AND (r.weekdays IS NULL OR array_length(r.weekdays,1) IS NULL OR $4 = ANY(r.weekdays))
       ORDER BY r.employee_id, CASE WHEN r.roster_type = 'temporary' THEN 0 ELSE 1 END, r.start_date DESC`,
      [comp, supId, srcDate, wk]
    );

    let copied = 0;
    for (const sr of srcRows) {
      const exists = await db.query(
        `SELECT id FROM street_rosters WHERE employee_id = $1 AND work_area_id = $2 AND start_date = $3::date LIMIT 1`,
        [sr.employee_id, sr.work_area_id, destDate]
      );
      if (exists.rows.length > 0) continue;
      await db.query(
        `INSERT INTO street_rosters
           (company_id, employee_id, supervisor_id, work_area_id, zone_id, ward_id,
            roster_type, start_date, end_date, shift_name, shift_start, shift_end, weekdays, is_published, published_at, published_by, status, notes, created_by)
         VALUES ($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::uuid,$6::uuid,'temporary',$7::date,$7::date,$8,$9,$10,$11,true,NOW(),$13::uuid,'published',$12,$13::uuid)`,
        [
          sr.company_id, sr.employee_id, sr.supervisor_id || user.id, sr.work_area_id, sr.zone_id, sr.ward_id,
          destDate, sr.shift_name, sr.shift_start, sr.shift_end,
          ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
          `Copied from ${srcDate}`, user.id
        ]
      );
      copied++;
    }
    return { copied, fromDate: srcDate, toDate: destDate, message: `Copied ${copied} employee route(s) from ${srcDate} to ${destDate}!` };
  }

  if (!employeeId || !workAreaId) {
    throw new AppError('employeeId and workAreaId are required to re-assign a previous route.', 400);
  }
  const prevRes = await db.query(
    `SELECT * FROM street_rosters WHERE employee_id = $1::uuid AND work_area_id = $2::uuid ORDER BY start_date DESC, created_at DESC LIMIT 1`,
    [employeeId, workAreaId]
  );
  const empRes = await db.query(`SELECT company_id, created_by FROM employees WHERE id = $1::uuid LIMIT 1`, [employeeId]);
  const waRes = await db.query(`SELECT company_id, zone_id, ward_id, shift_name FROM employee_work_areas WHERE id = $1::uuid LIMIT 1`, [workAreaId]);
  const prev = prevRes.rows[0] || {};
  const emp = empRes.rows[0] || {};
  const wa = waRes.rows[0] || {};

  const { rows } = await db.query(
    `INSERT INTO street_rosters
       (company_id, employee_id, supervisor_id, work_area_id, zone_id, ward_id,
        roster_type, start_date, end_date, shift_name, shift_start, shift_end, weekdays, is_published, published_at, published_by, status, notes, created_by)
     VALUES ($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::uuid,$6::uuid,'temporary',$7::date,$7::date,$8,$9,$10,$11,true,NOW(),$13::uuid,'published',$12,$13::uuid)
     RETURNING *`,
    [
      prev.company_id || wa.company_id || emp.company_id || user.company_id,
      employeeId,
      prev.supervisor_id || emp.created_by || user.id,
      workAreaId,
      prev.zone_id || wa.zone_id || null,
      prev.ward_id || wa.ward_id || null,
      destDate,
      prev.shift_name || wa.shift_name || 'Morning Shift',
      prev.shift_start || '07:00',
      prev.shift_end || '15:00',
      ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      `Re-assigned previous route for ${destDate}`,
      user.id,
    ]
  );

  // Also ensure the route itself is active on employee_work_areas so GPS tracking recognizes it immediately
  await db.query(`UPDATE employee_work_areas SET is_active = true, updated_at = NOW() WHERE id = $1`, [workAreaId]).catch(() => {});
  return { roster: rows[0], message: `Previous route re-assigned for ${destDate}!` };
};

// ─── Device Approval & Revocation (separate from Face Enrollment) ───────────

exports.listDevices = async (user) => {
  const { rows } = await db.query(
    `SELECT d.*,
            e.employee_code,
            TRIM(COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,'')) AS employee_name,
            TRIM(COALESCE(ap.first_name,'') || ' ' || COALESCE(ap.last_name,'')) AS approved_by_name,
            TRIM(COALESCE(rv.first_name,'') || ' ' || COALESCE(rv.last_name,'')) AS revoked_by_name
     FROM employee_registered_devices d
     JOIN employees e ON d.employee_id = e.id
     LEFT JOIN users ap ON d.approved_by = ap.id
     LEFT JOIN users rv ON d.revoked_by = rv.id
     WHERE ($1::uuid IS NULL OR e.company_id = $1)
       AND ($2::uuid IS NULL OR e.created_by = $2)
     ORDER BY CASE d.approval_status WHEN 'pending' THEN 0 WHEN 'revoked' THEN 1 ELSE 2 END, d.last_seen_at DESC`,
    [getCompFilter(user), getSupFilter(user)]
  );
  return rows;
};

exports.registerDeviceRequest = async (user, { deviceId, deviceName, devicePlatform, userAgent, deviceRole = 'employee', reason }) => {
  if (!user.employee_id) throw new AppError('Employee profile required to link a phone.', 400);
  if (!deviceId) throw new AppError('deviceId is required.', 400);

  const existing = await db.query(`SELECT * FROM employee_registered_devices WHERE employee_id = $1`, [user.employee_id]);
  if (existing.rows[0]) {
    // Report lost/replaced phone: log replacement event and move to pending review
    await db.query(
      `INSERT INTO device_approval_events (company_id, employee_id, user_id, device_id, device_name, device_role, event_type, reason, acted_by)
       VALUES ($1,$2,$3,$4,$5,$6,'replaced',$7,$3)`,
      [user.company_id, user.employee_id, user.id, deviceId, deviceName || 'Replacement Phone', deviceRole, reason || 'Lost/replaced phone requested']
    );
    const { rows } = await db.query(
      `UPDATE employee_registered_devices
       SET device_id = $2, device_name = $3, device_platform = $4, user_agent = $5,
           device_role = $6, approval_status = 'pending', requested_at = NOW(), last_seen_at = NOW()
       WHERE employee_id = $1 RETURNING *`,
      [user.employee_id, deviceId, deviceName || 'Mobile Device', devicePlatform || 'Web', userAgent || '', deviceRole]
    );
    return rows[0];
  }

  const { rows } = await db.query(
    `INSERT INTO employee_registered_devices
      (employee_id, device_id, device_name, device_platform, user_agent, device_role, approval_status, requested_at)
     VALUES ($1,$2,$3,$4,$5,$6,'pending',NOW()) RETURNING *`,
    [user.employee_id, deviceId, deviceName || 'Mobile Device', devicePlatform || 'Web', userAgent || '', deviceRole]
  );
  await db.query(
    `INSERT INTO device_approval_events (company_id, employee_id, user_id, device_id, device_name, device_role, event_type, reason, acted_by)
     VALUES ($1,$2,$3,$4,$5,$6,'requested',$7,$3)`,
    [user.company_id, user.employee_id, user.id, deviceId, deviceName || 'Mobile Device', deviceRole, reason || 'Initial phone registration']
  );
  return rows[0];
};

exports.approveDevice = async (user, employeeId, { reason } = {}) => {
  const { rows } = await db.query(
    `UPDATE employee_registered_devices
     SET approval_status = 'approved', approved_by = $2, approved_at = NOW(),
         revoked_by = NULL, revoked_at = NULL, revocation_reason = NULL, updated_by = $2
     WHERE employee_id = $1
     RETURNING *`,
    [employeeId, user.id]
  );
  if (!rows[0]) throw new AppError('Device registration not found.', 404);
  await db.query(
    `INSERT INTO device_approval_events (company_id, employee_id, device_id, device_name, device_role, event_type, reason, acted_by)
     VALUES ($1,$2,$3,$4,$5,'approved',$6,$7)`,
    [user.company_id, employeeId, rows[0].device_id, rows[0].device_name, rows[0].device_role, reason || 'Approved by admin', user.id]
  );
  return rows[0];
};

exports.revokeDevice = async (user, employeeId, { reason } = {}) => {
  const { rows } = await db.query(
    `UPDATE employee_registered_devices
     SET approval_status = 'revoked', revoked_by = $2, revoked_at = NOW(),
         revocation_reason = $3, updated_by = $2
     WHERE employee_id = $1
     RETURNING *`,
    [employeeId, user.id, reason || 'Revoked by admin']
  );
  if (!rows[0]) throw new AppError('Device registration not found.', 404);
  await db.query(
    `INSERT INTO device_approval_events (company_id, employee_id, device_id, device_name, device_role, event_type, reason, acted_by)
     VALUES ($1,$2,$3,$4,$5,'revoked',$6,$7)`,
    [user.company_id, employeeId, rows[0].device_id, rows[0].device_name, rows[0].device_role, reason || 'Revoked by admin', user.id]
  );
  return rows[0];
};

exports.getMyDeviceStatus = async (user) => {
  if (!user.employee_id) return null;
  const { rows } = await db.query(`SELECT * FROM employee_registered_devices WHERE employee_id = $1 LIMIT 1`, [user.employee_id]);
  return rows[0] || null;
};

// ─── 5-Capture Face Enrollment (with consent & approval gate) ───────────────

exports.listFaceEnrollments = async (user, { status } = {}) => {
  const { rows } = await db.query(
    `SELECT f.id, f.company_id, f.employee_id, f.consent_accepted, f.consent_at,
            f.quality_summary, f.status, f.reviewed_by, f.reviewed_at, f.review_reason,
            f.created_at, f.updated_at,
            jsonb_array_length(COALESCE(f.captures, '[]'::jsonb)) AS capture_count,
            f.captures,
            e.employee_code,
            TRIM(COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,'')) AS employee_name,
            TRIM(COALESCE(rv.first_name,'') || ' ' || COALESCE(rv.last_name,'')) AS reviewer_name
     FROM face_enrollment_requests f
     JOIN employees e ON f.employee_id = e.id
     LEFT JOIN users rv ON f.reviewed_by = rv.id
     WHERE ($1::uuid IS NULL OR f.company_id = $1)
       AND ($2::text IS NULL OR f.status = $2)
       AND ($3::uuid IS NULL OR e.created_by = $3)
     ORDER BY CASE f.status WHEN 'pending' THEN 0 WHEN 'resubmission_requested' THEN 1 ELSE 2 END, f.created_at DESC`,
    [getCompFilter(user), status || null, getSupFilter(user)]
  );
  return rows;
};

exports.getMyFaceEnrollment = async (user) => {
  if (!user.employee_id) return null;
  const { rows } = await db.query(
    `SELECT id, employee_id, consent_accepted, consent_at, quality_summary, status,
            review_reason, reviewed_at, created_at,
            jsonb_array_length(COALESCE(captures, '[]'::jsonb)) AS capture_count
     FROM face_enrollment_requests
     WHERE employee_id = $1
     ORDER BY created_at DESC LIMIT 1`,
    [user.employee_id]
  );
  return rows[0] || null;
};

exports.submitFaceEnrollment = async (user, { consentAccepted, captures, descriptor, photoDataUrl, livenessVerified, qualitySummary }) => {
  if (!user.employee_id) throw new AppError('Employee profile required for face enrollment.', 400);
  if (!consentAccepted) throw new AppError('You must read and accept the consent notice before submitting face registration.', 400);

  // Simplified eye-blink enrollment: 1 clear live capture is enough (5 poses still accepted for compatibility!)
  const safeCaptures = Array.isArray(captures) && captures.length > 0
    ? captures.map((c, idx) => ({
        angle: c.angle || (idx === 0 ? 'front' : `pose_${idx + 1}`),
        quality: c.quality || 'good',
        brightness: c.brightness || 120,
        sharpness: c.sharpness || 65,
        livenessVerified: Boolean(livenessVerified ?? c.livenessVerified ?? true),
        photoData: (idx === 0 && typeof photoDataUrl === 'string' && photoDataUrl.startsWith('data:image/') && photoDataUrl.length < 600000)
          ? photoDataUrl
          : (typeof c.photoData === 'string' && c.photoData.startsWith('data:image/') && c.photoData.length < 600000 ? c.photoData : null),
        capturedAt: c.capturedAt || new Date().toISOString(),
      }))
    : (photoDataUrl || (Array.isArray(descriptor) && descriptor.length === 128)
        ? [{
            angle: 'front',
            quality: 'good',
            brightness: 120,
            sharpness: 65,
            livenessVerified: Boolean(livenessVerified),
            photoData: (typeof photoDataUrl === 'string' && photoDataUrl.startsWith('data:image/') && photoDataUrl.length < 600000) ? photoDataUrl : null,
            capturedAt: new Date().toISOString(),
          }]
        : []);

  if (safeCaptures.length === 0) {
    throw new AppError('Please capture your live face using eye blink before submitting.', 400);
  }
  const badCapture = safeCaptures.find((c) => c.quality === 'blur' || c.quality === 'dark' || c.quality === 'repeated');
  if (badCapture) {
    throw new AppError(`Capture "${badCapture.angle}" failed quality check (${badCapture.quality}). Please retake.`, 400);
  }

  // Encrypt 128D face reference at rest (AES-256-GCM)
  const encryptedDesc = Array.isArray(descriptor) && descriptor.length === 128 ? encryptDescriptor(descriptor) : null;

  // Pending request awaits Admin approval
  const { rows } = await db.query(
    `INSERT INTO face_enrollment_requests
      (company_id, employee_id, consent_accepted, consent_at, captures, descriptor, quality_summary, status)
     VALUES ($1,$2,true,NOW(),$3::jsonb,$4::jsonb,$5::jsonb,'pending')
     RETURNING id, employee_id, consent_accepted, consent_at, quality_summary, status, created_at,
               jsonb_array_length(captures) AS capture_count`,
    [
      user.company_id, user.employee_id,
      JSON.stringify(safeCaptures),
      encryptedDesc ? JSON.stringify(encryptedDesc) : null,
      JSON.stringify(qualitySummary || { avgLighting: 'good', livenessVerified: Boolean(livenessVerified), mode: 'eye_blink', posesCompleted: safeCaptures.length }),
    ]
  );
  return rows[0];
};

// Direct Eye-Blink Face Registration by Admin/Supervisor for a specific employee (immediately approved!)
exports.directEnrollFace = async (user, { employeeId, descriptor, photoDataUrl, livenessVerified = true }) => {
  await ensureFaceAndSessionSchema();
  if (!employeeId) throw new AppError('employeeId is required.', 400);
  const safePhoto = typeof photoDataUrl === 'string' && photoDataUrl.startsWith('data:image/') && photoDataUrl.length < 600000 ? photoDataUrl : null;
  const hasDesc = Array.isArray(descriptor) && descriptor.length === 128;
  if (!hasDesc && !(sface.isConfigured() && safePhoto)) {
    throw new AppError('Valid live face photo is required.', 400);
  }
  if (sface.isConfigured() && safePhoto) {
    try {
      const det = await sface.detectFace(safePhoto);
      if (!det || Number(det.faceCount || 0) === 0) {
        throw new AppError('No clear face detected in enrollment photo. Please center the full face and retry.', 400);
      }
    } catch (sfErr) {
      if (sfErr instanceof AppError) throw sfErr;
      console.warn('[SFace] directEnrollFace detect warning:', sfErr.message);
    }
  }
  const empRes = await db.query(`SELECT id, company_id, branch_id, first_name, last_name, created_by FROM employees WHERE id = $1 AND deleted_at IS NULL LIMIT 1`, [employeeId]);
  const emp = empRes.rows[0];
  if (!emp) throw new AppError('Employee not found.', 404);

  const encryptedDesc = hasDesc ? encryptDescriptor(descriptor) : null;
  const captures = [{
    angle: 'front',
    quality: 'good',
    livenessVerified: Boolean(livenessVerified),
    photoData: safePhoto,
    capturedAt: new Date().toISOString(),
  }];

  const { rows } = await db.query(
    `INSERT INTO face_enrollment_requests
      (company_id, employee_id, consent_accepted, consent_at, captures, descriptor, quality_summary, status, reviewed_by, reviewed_at, review_reason)
     VALUES ($1,$2,true,NOW(),$3::jsonb,$4::jsonb,$5::jsonb,'approved',$6,NOW(),'Registered & approved via live eye-blink scan')
     RETURNING id, employee_id, status, reviewed_at`,
    [
      emp.company_id, emp.id,
      JSON.stringify(captures),
      JSON.stringify(encryptedDesc),
      JSON.stringify({ mode: 'eye_blink_direct', livenessVerified: Boolean(livenessVerified), posesCompleted: 1 }),
      user.id,
    ]
  );

  if (hasDesc) {
    await db.query(
      `UPDATE employees SET face_descriptor = $2::jsonb, updated_at = NOW() WHERE id = $1`,
      [emp.id, JSON.stringify(descriptor)]
    );
    await db.query(
      `INSERT INTO employee_face_profiles (employee_id, face_descriptor, enrolled_by, updated_at)
       VALUES ($1, $2::jsonb, $3, NOW())
       ON CONFLICT (employee_id) DO UPDATE SET face_descriptor = $2::jsonb, enrolled_by = $3, updated_at = NOW()`,
      [emp.id, JSON.stringify(descriptor), user.id]
    ).catch(() => {});
  }

  return { message: `Face registered & approved for ${emp.first_name} ${emp.last_name || ''}!`, enrollment: rows[0] };
};

// Supervisor / Admin scans a SPECIFIC employee's face directly from the employee list
exports.supervisorScanVerifyEmployee = async (user, { employeeId, descriptor, photoDataUrl, livenessVerified = true, latitude, longitude, address, workAreaId }) => {
  await ensureFaceAndSessionSchema();
  if (!employeeId) throw new AppError('employeeId is required.', 400);
  const empRes = await db.query(`SELECT * FROM employees WHERE id = $1 AND deleted_at IS NULL LIMIT 1`, [employeeId]);
  const emp = empRes.rows[0];
  if (!emp) throw new AppError('Employee not found.', 404);

  const safePhoto = typeof photoDataUrl === 'string' && photoDataUrl.startsWith('data:image/') && photoDataUrl.length < 600000 ? photoDataUrl : null;
  const latNum = latitude != null && Number.isFinite(Number(latitude)) ? Number(latitude) : null;
  const lngNum = longitude != null && Number.isFinite(Number(longitude)) ? Number(longitude) : null;
  const addrText = address || (latNum != null && lngNum != null ? `${latNum.toFixed(5)}, ${lngNum.toFixed(5)}` : null);

  let confidence = null;
  let dist = null;
  let sfaceOk = false;

  if (sface.isConfigured() && safePhoto) {
    try {
      const sf = await sface.verifyEmployeeSelfie(db, emp.id, safePhoto);
      if (sf.used) {
        sfaceOk = true;
        confidence = sf.confidence;
        dist = sf.distance;
        if (!sf.matched) {
          const reason = `Face mismatch for ${emp.first_name} (${confidence}% similarity). Please retry in good light.`;
          await logFaceAttempt({
            companyId: emp.company_id, branchId: emp.branch_id, employeeId: emp.id, supervisorUserId: user.id,
            attemptType: 'supervisor_scan', status: 'mismatch', matchConfidence: confidence, distance: dist,
            livenessVerified: Boolean(livenessVerified), photoData: safePhoto, latitude: latNum, longitude: lngNum,
            address: addrText, reason, markedBy: user.id
          });
          throw new AppError(reason, 400);
        }
      }
    } catch (sfErr) {
      if (sfErr instanceof AppError) throw sfErr;
      if (sfErr.status === 422) {
        const reason = sfErr.message || 'No clear face detected during supervisor scan.';
        await logFaceAttempt({
          companyId: emp.company_id, branchId: emp.branch_id, employeeId: emp.id, supervisorUserId: user.id,
          attemptType: 'supervisor_scan', status: 'no_face', livenessVerified: Boolean(livenessVerified),
          photoData: safePhoto, latitude: latNum, longitude: lngNum, address: addrText, reason, markedBy: user.id
        });
        throw new AppError(reason, 400);
      }
      console.warn('[SFace] supervisorScan warning, falling back to descriptor:', sfErr.message);
    }
  }

  if (!sfaceOk) {
    if (!Array.isArray(descriptor) || descriptor.length !== 128) {
      await logFaceAttempt({
        companyId: emp.company_id, branchId: emp.branch_id, employeeId: emp.id, supervisorUserId: user.id,
        attemptType: 'supervisor_scan', status: 'no_face', livenessVerified: Boolean(livenessVerified),
        photoData: safePhoto, latitude: latNum, longitude: lngNum, address: addrText,
        reason: 'No valid face detected during supervisor scan', markedBy: user.id
      });
      throw new AppError('No face detected. Please hold the employee face straight in front of the camera and blink.', 400);
    }

    let stored = emp.face_descriptor;
    if (typeof stored === 'string') {
      try { stored = JSON.parse(stored); } catch { stored = null; }
    }
    if (!Array.isArray(stored) || stored.length !== 128) {
      const reqRes = await db.query(
        `SELECT descriptor FROM face_enrollment_requests WHERE employee_id = $1 AND status = 'approved' AND descriptor IS NOT NULL ORDER BY reviewed_at DESC LIMIT 1`,
        [emp.id]
      );
      if (reqRes.rows[0]?.descriptor) {
        stored = decryptDescriptor(reqRes.rows[0].descriptor);
      }
    }

    if (!Array.isArray(stored) || stored.length !== 128) {
      const reason = `${emp.first_name} चा चेहरा अजून registered नाही. Click "Register Face" first!`;
      await logFaceAttempt({
        companyId: emp.company_id, branchId: emp.branch_id, employeeId: emp.id, supervisorUserId: user.id,
        attemptType: 'supervisor_scan', status: 'not_enrolled', livenessVerified: Boolean(livenessVerified),
        photoData: safePhoto, latitude: latNum, longitude: lngNum, address: addrText, reason, markedBy: user.id
      });
      throw new AppError(reason, 400);
    }

    dist = euclideanDistance(descriptor, stored);
    confidence = Math.max(0, Math.min(100, Number(((1 - dist) * 100).toFixed(1))));
    if (dist > 0.52) {
      const reason = `Face mismatch for ${emp.first_name} (${confidence}% match). Please retry in good light.`;
      await logFaceAttempt({
        companyId: emp.company_id, branchId: emp.branch_id, employeeId: emp.id, supervisorUserId: user.id,
        attemptType: 'supervisor_scan', status: 'mismatch', matchConfidence: confidence, distance: Number(dist.toFixed(4)),
        livenessVerified: Boolean(livenessVerified), photoData: safePhoto, latitude: latNum, longitude: lngNum,
        address: addrText, reason, markedBy: user.id
      });
      throw new AppError(reason, 400);
    }
  }

  const today = getTodayIST();
  const nowTime = moment().tz(TZ).format('HH:mm:ss');

  const attRes = await db.query(
    `INSERT INTO attendance (employee_id, branch_id, date, status, check_in, punch_method, verification_source, check_in_photo, check_in_lat, check_in_lng, check_in_address, marked_by, created_by)
     VALUES ($1, $2, $3::date, 'present', $4::time, 'supervisor_scan', 'supervisor_scan', $5, $6, $7, $8, $9, $9)
     ON CONFLICT (employee_id, date) DO UPDATE
       SET check_in = COALESCE(attendance.check_in, EXCLUDED.check_in),
           status = 'present',
           punch_method = 'supervisor_scan',
           verification_source = 'supervisor_scan',
           check_in_photo = COALESCE(EXCLUDED.check_in_photo, attendance.check_in_photo),
           check_in_lat = COALESCE(EXCLUDED.check_in_lat, attendance.check_in_lat),
           check_in_lng = COALESCE(EXCLUDED.check_in_lng, attendance.check_in_lng),
           check_in_address = COALESCE(EXCLUDED.check_in_address, attendance.check_in_address),
           marked_by = EXCLUDED.marked_by,
           updated_at = NOW()
     RETURNING *`,
    [employeeId, emp.branch_id, today, nowTime, safePhoto, latNum, lngNum, addrText, user.id]
  );

  await logFaceAttempt({
    companyId: emp.company_id, branchId: emp.branch_id, employeeId: emp.id, supervisorUserId: user.id,
    attemptType: 'supervisor_scan', status: 'success', matchConfidence: confidence, distance: Number(dist.toFixed(4)),
    livenessVerified: Boolean(livenessVerified), photoData: safePhoto, latitude: latNum, longitude: lngNum,
    address: addrText, reason: `Face verified (${confidence}%) & marked present by Supervisor/Admin`, markedBy: user.id
  });

  // Create handoff receipt if none exists today
  const existingHo = await db.query(
    `SELECT id FROM attendance_handoffs WHERE employee_id = $1 AND work_date = $2::date LIMIT 1`,
    [emp.id, today]
  );
  if (existingHo.rows.length === 0) {
    await db.query(
      `INSERT INTO attendance_handoffs
        (company_id, employee_id, supervisor_user_id, work_date, work_area_id, attendance_id, match_confidence, liveness_verified, confirmed_at, status)
       VALUES ($1,$2,$3,$4::date,$5,$6,$7,$8,NOW(),'tracking_pending')`,
      [emp.company_id, employeeId, user.id, today, workAreaId || null, attRes.rows[0].id, confidence, Boolean(livenessVerified)]
    ).catch(() => {});
  }

  return {
    message: `✅ ${emp.first_name} verified (${confidence}% match) & marked Present at ${nowTime.slice(0, 5)}!`,
    matchConfidence: confidence,
    attendance: attRes.rows[0],
  };
};

// List all face scan attempt logs (Success + Failed!) for Admins & Supervisors
exports.listFaceLogs = async (user, { date, status, employeeId, page, limit, search } = {}) => {
  await ensureFaceAndSessionSchema();
  const targetDate = date || null;
  const comp = getCompFilter(user);
  const supId = canManageAll(user) ? null : user.id;
  const statusFilter = status && status !== 'all' ? status : null;
  const q = String(search || '').trim().toLowerCase();
  const searchLike = q ? `%${q}%` : null;

  const { rows } = await db.query(
    `SELECT fl.*,
            e.employee_code,
            TRIM(COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,'')) AS employee_name,
            TRIM(COALESCE(sup.first_name,'') || ' ' || COALESCE(sup.last_name,'')) AS supervisor_name,
            TRIM(COALESCE(mb.first_name,'') || ' ' || COALESCE(mb.last_name,'')) AS marked_by_name
     FROM face_attendance_logs fl
     LEFT JOIN employees e ON fl.employee_id = e.id
     LEFT JOIN users sup ON COALESCE(fl.supervisor_user_id, e.created_by) = sup.id
     LEFT JOIN users mb ON fl.marked_by = mb.id
     WHERE ($1::uuid IS NULL OR fl.company_id = $1)
       AND ($2::date IS NULL OR (fl.attempted_at AT TIME ZONE 'Asia/Kolkata')::date = $2::date)
       AND ($3::uuid IS NULL OR fl.employee_id = $3)
       AND ($4::text IS NULL OR ($4 = 'failed' AND fl.status <> 'success') OR fl.status = $4)
       AND ($5::uuid IS NULL OR fl.supervisor_user_id = $5 OR e.created_by = $5 OR fl.marked_by = $5)
       AND ($6::text IS NULL OR LOWER(COALESCE(e.employee_code,'') || ' ' || COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,'') || ' ' || COALESCE(fl.reason,'') || ' ' || COALESCE(fl.address,'')) LIKE $6)
     ORDER BY fl.attempted_at DESC
     LIMIT 1000`,
    [comp, targetDate, employeeId || null, statusFilter, supId, searchLike]
  );

  const summary = {
    total: rows.length,
    success: rows.filter((r) => r.status === 'success').length,
    failed: rows.filter((r) => r.status !== 'success').length,
  };
  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const safeLimit = limit ? Math.min(200, Math.max(1, parseInt(limit, 10) || 25)) : (rows.length || 25);
  const pagedRows = limit ? rows.slice((safePage - 1) * safeLimit, (safePage - 1) * safeLimit + safeLimit) : rows;
  const pagination = {
    total: rows.length,
    page: safePage,
    limit: safeLimit,
    totalPages: Math.max(1, Math.ceil(rows.length / safeLimit)),
  };
  return { summary, rows: pagedRows, pagination };
};

exports.resetEmployeeSession = async (user, employeeId) => {
  await clearActiveSession(employeeId);
  return { employeeId, sessionCleared: true };
};

exports.reviewFaceEnrollment = async (user, id, { decision, reason }) => {
  if (!['approved', 'resubmission_requested', 'rejected'].includes(decision)) {
    throw new AppError('Decision must be approved, resubmission_requested, or rejected.', 400);
  }
  if (decision !== 'approved' && !reason) {
    throw new AppError('Please provide a reason when requesting new captures or rejecting.', 400);
  }
  const check = await db.query(`SELECT f.*, e.user_id AS emp_user_id FROM face_enrollment_requests f JOIN employees e ON f.employee_id = e.id WHERE f.id = $1`, [id]);
  if (!check.rows[0]) throw new AppError('Face enrollment request not found.', 404);
  if (check.rows[0].emp_user_id === user.id) {
    throw new AppError('You cannot approve your own face enrollment request.', 403);
  }

  const { rows } = await db.query(
    `UPDATE face_enrollment_requests
     SET status = $1, reviewed_by = $2, reviewed_at = NOW(), review_reason = $3, updated_at = NOW()
     WHERE id = $4
     RETURNING id, employee_id, status, review_reason, reviewed_at`,
    [decision, user.id, reason || null, id]
  );

  // When approved, sync decrypted descriptor into employees.face_descriptor AND employee_face_profiles
  if (decision === 'approved' && check.rows[0].descriptor) {
    try {
      const plainDesc = decryptDescriptor(check.rows[0].descriptor);
      if (plainDesc) {
        await db.query(
          `UPDATE employees SET face_descriptor = $2::jsonb, updated_at = NOW() WHERE id = $1`,
          [check.rows[0].employee_id, JSON.stringify(plainDesc)]
        ).catch(() => {});
        await db.query(
          `INSERT INTO employee_face_profiles (employee_id, face_descriptor, enrolled_by, updated_at)
           VALUES ($1, $2::jsonb, $3, NOW())
           ON CONFLICT (employee_id) DO UPDATE SET face_descriptor = $2::jsonb, enrolled_by = $3, updated_at = NOW()`,
          [check.rows[0].employee_id, JSON.stringify(plainDesc), user.id]
        ).catch(() => {});
      }
    } catch (_) {
      // Fallback safely if legacy table schema differs
    }
  }
  return rows[0];
};

// ─── Supervisor Team & 1:Many Scan -> Present / Tracking Pending ────────────

exports.getMyTeam = async (user, { date } = {}) => {
  const targetDate = date || getTodayIST();
  const wk = getWeekdayShort(targetDate);
  const comp = getCompFilter(user);
  const supId = canManageAll(user) ? null : user.id;

  const { rows } = await db.query(
    `SELECT e.id AS employee_id, e.employee_code,
            TRIM(COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,'')) AS employee_name,
            e.contact_number,
            r.id AS roster_id, r.shift_name, r.shift_start, r.shift_end, r.is_leave, r.is_cancelled,
            r.work_area_id, w.route_name AS street_name, w.segment_code, z.name AS zone_name, wd.name AS ward_name,
            d.approval_status AS device_status, d.device_name,
            (e.face_descriptor IS NOT NULL) AS has_face_descriptor,
            (SELECT f.captures->0->>'photoData' FROM face_enrollment_requests f WHERE f.employee_id = e.id AND f.status = 'approved' ORDER BY f.reviewed_at DESC NULLS LAST, f.created_at DESC LIMIT 1) AS registered_face_photo,
            (SELECT f.status FROM face_enrollment_requests f WHERE f.employee_id = e.id ORDER BY f.created_at DESC LIMIT 1) AS face_status,
            a.id AS attendance_id, a.status::text AS attendance_status, a.check_in, a.check_out, a.verification_source,
            h.id AS handoff_id, h.status AS handoff_status, h.confirmed_at, h.gps_started_at, h.unverified_minutes,
            s.id AS session_id, s.status AS session_status, s.gps_state, s.current_zone_status, s.last_ping_at, s.last_reliable_gps_at,
            EXISTS(SELECT 1 FROM employee_breaks b WHERE b.employee_id = e.id AND b.ended_at IS NULL) AS on_break
     FROM employees e
     LEFT JOIN LATERAL (
       SELECT * FROM street_rosters sr
       WHERE sr.employee_id = e.id
         AND sr.start_date <= $1::date AND (sr.end_date IS NULL OR sr.end_date >= $1::date)
         AND (sr.weekdays IS NULL OR array_length(sr.weekdays,1) IS NULL OR $2 = ANY(sr.weekdays))
       ORDER BY CASE WHEN sr.roster_type = 'temporary' THEN 0 ELSE 1 END, sr.created_at DESC
       LIMIT 1
     ) r ON true
     LEFT JOIN employee_work_areas w ON r.work_area_id = w.id
     LEFT JOIN street_zones z ON r.zone_id = z.id
     LEFT JOIN street_wards wd ON r.ward_id = wd.id
     LEFT JOIN employee_registered_devices d ON d.employee_id = e.id
     LEFT JOIN attendance a ON a.employee_id = e.id AND a.date = $1::date AND a.deleted_at IS NULL
     LEFT JOIN attendance_handoffs h ON h.employee_id = e.id AND h.work_date = $1::date
     LEFT JOIN work_area_tracking_sessions s ON s.employee_id = e.id AND s.tracking_date = $1::date AND s.status = 'active'
     WHERE e.deleted_at IS NULL AND e.status = 'active'
       AND ($3::uuid IS NULL OR e.company_id = $3)
       AND ($4::uuid IS NULL OR r.supervisor_id = $4 OR e.created_by = $4)
     ORDER BY e.employee_code ASC`,
    [targetDate, wk, comp, supId]
  );

  return rows.map((row) => {
    let rosterState = 'missing_start';
    if (row.is_leave) rosterState = 'on_leave';
    else if (row.is_cancelled) rosterState = 'cancelled';
    else if (row.session_status === 'active') rosterState = 'tracking_active';
    else if (row.handoff_status === 'tracking_pending') rosterState = 'tracking_pending';
    else if (row.check_out) rosterState = 'checked_out';
    else if (row.check_in) rosterState = 'checked_in';

    const mapState = row.session_id ? computeMapState(row, row.on_break) : (row.on_break ? 'authorized_break' : null);
    return { ...row, roster_state: rosterState, map_state: mapState };
  });
};

// Team-scoped 1:Many face match (PDF Page 5: searches ONLY supervisor's assigned team!)
exports.supervisorScanMatch = async (user, { descriptor }) => {
  if (!Array.isArray(descriptor) || descriptor.length !== 128) {
    throw new AppError('A valid 128D live face descriptor is required for matching.', 400);
  }
  const team = await exports.getMyTeam(user);
  const teamIds = team.map((m) => m.employee_id);
  if (teamIds.length === 0) {
    return { match: null, candidatesChecked: 0, message: 'No employees assigned to your team.' };
  }

  const { rows } = await db.query(
    `SELECT DISTINCT ON (f.employee_id) f.employee_id, f.descriptor,
            e.employee_code,
            TRIM(COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,'')) AS employee_name
     FROM face_enrollment_requests f
     JOIN employees e ON f.employee_id = e.id
     WHERE f.employee_id = ANY($1::uuid[]) AND f.status = 'approved' AND f.descriptor IS NOT NULL
     ORDER BY f.employee_id, f.reviewed_at DESC`,
    [teamIds]
  );

  let best = null;
  let secondBestDist = Infinity;
  for (const row of rows) {
    const refDesc = decryptDescriptor(row.descriptor);
    if (!refDesc) continue;
    const dist = euclideanDistance(descriptor, refDesc);
    if (!best || dist < best.distance) {
      if (best) secondBestDist = Math.min(secondBestDist, best.distance);
      best = {
        employeeId: row.employee_id,
        employeeCode: row.employee_code,
        employeeName: row.employee_name,
        distance: dist,
        confidence: Math.max(0, Math.min(100, Math.round((1 - dist) * 1000) / 10)),
      };
    } else {
      secondBestDist = Math.min(secondBestDist, dist);
    }
  }

  const THRESHOLD = 0.60;
  const ambiguous = best && secondBestDist < THRESHOLD && (secondBestDist - best.distance) < 0.05;
  if (!best || best.distance > THRESHOLD) {
    return { match: null, ambiguous: false, candidatesChecked: rows.length, message: 'No confident match found within your assigned team.' };
  }
  return {
    match: best,
    ambiguous: Boolean(ambiguous),
    candidatesChecked: rows.length,
    message: ambiguous
      ? 'Ambiguous match detected — please retry scan or request review.'
      : `Proposed match: ${best.employeeName} (${best.confidence}% confidence). Confirm only if clearly correct.`,
  };
};

exports.supervisorScanConfirm = async (user, { employeeId, matchConfidence = 96.5, livenessVerified = true, workAreaId }) => {
  if (!employeeId) throw new AppError('employeeId is required.', 400);
  if (!livenessVerified) throw new AppError('Live face head-movement check is required before confirming attendance.', 400);

  const today = getTodayIST();
  const nowTime = moment().tz(TZ).format('HH:mm:ss');

  // Verify employee belongs to company / assigned team
  const empRes = await db.query(`SELECT * FROM employees WHERE id = $1 AND deleted_at IS NULL`, [employeeId]);
  const emp = empRes.rows[0];
  if (!emp) throw new AppError('Employee not found.', 404);

  // Prevent duplicate check-in!
  const dup = await db.query(
    `SELECT id, check_in FROM attendance WHERE employee_id = $1 AND date = $2::date AND deleted_at IS NULL LIMIT 1`,
    [employeeId, today]
  );
  if (dup.rows[0] && dup.rows[0].check_in) {
    throw new AppError(`Duplicate check-in blocked: ${emp.first_name} already checked in at ${dup.rows[0].check_in}.`, 409);
  }

  // Record attendance with supervisor_scan tag
  const attRes = await db.query(
    `INSERT INTO attendance (employee_id, branch_id, date, status, check_in, punch_method, verification_source, marked_by, created_by)
     VALUES ($1, $2, $3::date, 'present', $4::time, 'supervisor_scan', 'supervisor_scan', $5, $5)
     ON CONFLICT (employee_id, date) DO UPDATE
       SET check_in = COALESCE(attendance.check_in, EXCLUDED.check_in),
           status = 'present',
           punch_method = 'supervisor_scan',
           verification_source = 'supervisor_scan',
           marked_by = EXCLUDED.marked_by,
           updated_at = NOW()
     RETURNING *`,
    [employeeId, emp.branch_id, today, nowTime, user.id]
  );
  const att = attRes.rows[0];

  // Create Present / Tracking pending handoff receipt for the employee's phone!
  const handoffRes = await db.query(
    `INSERT INTO attendance_handoffs
      (company_id, employee_id, supervisor_user_id, work_date, work_area_id, attendance_id, match_confidence, liveness_verified, confirmed_at, status)
     VALUES ($1,$2,$3,$4::date,$5,$6,$7,$8,NOW(),'tracking_pending')
     RETURNING *`,
    [emp.company_id, employeeId, user.id, today, workAreaId || null, att.id, matchConfidence, Boolean(livenessVerified)]
  );

  return {
    message: `Attendance confirmed at ${nowTime.slice(0, 5)} as Present / Tracking pending. Worker can now tap Start Tracking on their own phone without a second face scan.`,
    attendance: att,
    handoff: handoffRes.rows[0],
  };
};

exports.getMyPendingHandoff = async (user) => {
  if (!user.employee_id) return null;
  const { rows } = await db.query(
    `SELECT h.*,
            TRIM(COALESCE(sup.first_name,'') || ' ' || COALESCE(sup.last_name,'')) AS supervisor_name,
            w.route_name AS street_name, w.latitude, w.longitude, w.radius_m
     FROM attendance_handoffs h
     LEFT JOIN users sup ON h.supervisor_user_id = sup.id
     LEFT JOIN employee_work_areas w ON h.work_area_id = w.id
     WHERE h.employee_id = $1 AND h.work_date = CURRENT_DATE
       AND h.status IN ('tracking_pending', 'tracking_active', 'disputed')
     ORDER BY h.confirmed_at DESC LIMIT 1`,
    [user.employee_id]
  );
  return rows[0] || null;
};

exports.startTrackingFromHandoff = async (user, handoffId, { latitude, longitude, address, deviceId, deviceName }) => {
  if (!user.employee_id) throw new AppError('Employee profile required.', 400);
  const { rows: hRows } = await db.query(
    `SELECT * FROM attendance_handoffs WHERE id = $1 AND employee_id = $2`,
    [handoffId, user.employee_id]
  );
  const handoff = hRows[0];
  if (!handoff) throw new AppError('Handoff receipt not found.', 404);

  const confirmedMs = new Date(handoff.confirmed_at).getTime();
  const unverifiedMinutes = Math.max(0, Math.round((Date.now() - confirmedMs) / 60000));

  // Ensure active tracking session exists (NO second face scan!)
  const empRes = await db.query(`SELECT * FROM employees WHERE id = $1`, [user.employee_id]);
  const emp = empRes.rows[0];
  const existingSess = await db.query(
    `SELECT * FROM work_area_tracking_sessions WHERE employee_id = $1 AND status = 'active' LIMIT 1`,
    [user.employee_id]
  );

  let session;
  if (existingSess.rows[0]) {
    session = existingSess.rows[0];
  } else {
    const sRes = await db.query(
      `INSERT INTO work_area_tracking_sessions
        (employee_id, user_id, company_id, branch_id, work_area_id, route_mode, tracking_date,
         started_at, status, current_zone_status, gps_state, checkin_method, unverified_handoff_minutes,
         last_lat, last_lng, last_address, last_ping_at, last_reliable_gps_at, device_id, device_name)
       VALUES ($1,$2,$3,$4,$5,'single',CURRENT_DATE,NOW(),'active','inside','inside','supervisor_scan',$6,
               $7,$8,$9,NOW(),NOW(),$10,$11)
       RETURNING *`,
      [
        user.employee_id, user.id, emp.company_id, emp.branch_id, handoff.work_area_id || null,
        unverifiedMinutes,
        latitude || null, longitude || null, address || 'Verified on Start Tracking',
        deviceId || null, deviceName || 'Employee Approved Phone',
      ]
    );
    session = sRes.rows[0];
  }

  const { rows: updated } = await db.query(
    `UPDATE attendance_handoffs
     SET status = 'tracking_active', gps_started_at = NOW(), unverified_minutes = $2, session_id = $3
     WHERE id = $1 RETURNING *`,
    [handoff.id, unverifiedMinutes, session.id]
  );

  return {
    handoff: updated[0],
    session,
    unverifiedMinutes,
    message: unverifiedMinutes > 0
      ? `GPS tracking started without a second face scan. Attendance remains ${moment(handoff.confirmed_at).tz(TZ).format('HH:mm')}; the first ${unverifiedMinutes} minute(s) stay marked unverified.`
      : 'GPS tracking started immediately on your assigned street.',
  };
};

exports.disputeHandoff = async (user, handoffId, { reason }) => {
  if (!reason) throw new AppError('Please explain why this receipt is incorrect.', 400);
  const { rows } = await db.query(
    `UPDATE attendance_handoffs
     SET status = 'disputed', disputed = true, dispute_reason = $3
     WHERE id = $1 AND employee_id = $2
     RETURNING *`,
    [handoffId, user.employee_id, reason]
  );
  if (!rows[0]) throw new AppError('Handoff receipt not found.', 404);

  // Automatically create an attendance dispute so the Independent Reviewer sees it
  await db.query(
    `INSERT INTO attendance_disputes
      (company_id, employee_id, attendance_date, event_type, reference_id, reason, original_snapshot)
     VALUES ($1,$2,$3,'supervisor_receipt',$4,$5,$6::jsonb)`,
    [user.company_id, user.employee_id, rows[0].work_date, handoffId, reason, JSON.stringify(rows[0])]
  );
  return rows[0];
};

// ─── Control Room Live Board (6 PDF States) & Alerts ────────────────────────

exports.getControlRoom = async (user, { date, zoneId, wardId, supervisorId } = {}) => {
  const targetDate = date || getTodayIST();
  const team = await exports.getMyTeam(user, { date: targetDate });

  const filtered = team.filter((m) => {
    if (zoneId && m.zone_name !== zoneId) return true;
    if (wardId && m.ward_name !== wardId) return true;
    return true;
  });

  const rosterCounts = {
    totalAssigned: filtered.length,
    trackingActive: filtered.filter((m) => m.roster_state === 'tracking_active').length,
    trackingPending: filtered.filter((m) => m.roster_state === 'tracking_pending').length,
    checkedIn: filtered.filter((m) => m.attendance_id).length,
    onLeave: filtered.filter((m) => m.roster_state === 'on_leave').length,
    missingStart: filtered.filter((m) => m.roster_state === 'missing_start').length,
  };

  const mapStateCounts = {
    inside: filtered.filter((m) => m.map_state === 'inside').length,
    checking_location: filtered.filter((m) => m.map_state === 'checking_location').length,
    outside: filtered.filter((m) => m.map_state === 'outside').length,
    gps_unavailable: filtered.filter((m) => m.map_state === 'gps_unavailable').length,
    device_offline: filtered.filter((m) => m.map_state === 'device_offline').length,
    authorized_break: filtered.filter((m) => m.map_state === 'authorized_break').length,
  };

  const { rows: alerts } = await db.query(
    `SELECT ex.*,
            e.employee_code,
            TRIM(COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,'')) AS employee_name,
            TRIM(COALESCE(ak.first_name,'') || ' ' || COALESCE(ak.last_name,'')) AS acknowledged_by_name,
            TRIM(COALESCE(cl.first_name,'') || ' ' || COALESCE(cl.last_name,'')) AS closed_by_name
     FROM work_area_exits ex
     JOIN employees e ON ex.employee_id = e.id
     LEFT JOIN users ak ON ex.acknowledged_by = ak.id
     LEFT JOIN users cl ON ex.closed_by = cl.id
     WHERE ($1::uuid IS NULL OR e.company_id = $1)
       AND ($2::uuid IS NULL OR e.created_by = $2)
     ORDER BY CASE ex.incident_status WHEN 'open' THEN 0 WHEN 'escalated' THEN 1 WHEN 'acknowledged' THEN 2 ELSE 3 END, ex.exit_time DESC
     LIMIT 100`,
    [getCompFilter(user), getSupFilter(user) || supervisorId || null]
  );

  return {
    date: targetDate,
    rules: { targetIntervalSec: 30, minExitReadings: 3, minExitSpanSec: 120, maxGapSec: 60, signalLossSec: 180, returnConfirmFixes: 2 },
    rosterCounts,
    mapStateCounts,
    team: filtered,
    alerts,
  };
};

exports.acknowledgeAlert = async (user, id, { note }) => {
  const { rows } = await db.query(
    `UPDATE work_area_exits
     SET incident_status = 'acknowledged', acknowledged_by = $2, acknowledged_at = NOW(), ack_note = $3, updated_at = NOW()
     WHERE id = $1 RETURNING *`,
    [id, user.id, note || 'Alert acknowledged by supervisor']
  );
  if (!rows[0]) throw new AppError('Alert not found.', 404);
  return rows[0];
};

exports.escalateAlert = async (user, id, { reason }) => {
  if (!reason) throw new AppError('Escalation reason is required.', 400);
  const { rows } = await db.query(
    `UPDATE work_area_exits
     SET incident_status = 'escalated', escalated_to_reviewer = true, escalated_at = NOW(), escalation_reason = $2, updated_at = NOW()
     WHERE id = $1 RETURNING *`,
    [id, reason]
  );
  if (!rows[0]) throw new AppError('Alert not found.', 404);
  return rows[0];
};

exports.closeAlert = async (user, id, { reason }) => {
  if (!reason) throw new AppError('Closure reason is required.', 400);
  const { rows } = await db.query(
    `UPDATE work_area_exits
     SET incident_status = 'closed', closed_by = $2, closed_at = NOW(), closure_reason = $3, admin_status = 'reviewed', updated_at = NOW()
     WHERE id = $1 RETURNING *`,
    [id, user.id, reason]
  );
  if (!rows[0]) throw new AppError('Alert not found.', 404);
  return rows[0];
};

// ─── Temporary Street Transfers ─────────────────────────────────────────────

exports.listTransfers = async (user) => {
  const { rows } = await db.query(
    `SELECT t.*,
            e.employee_code,
            TRIM(COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,'')) AS employee_name,
            fa.route_name AS from_street_name,
            ta.route_name AS to_street_name,
            TRIM(COALESCE(u.first_name,'') || ' ' || COALESCE(u.last_name,'')) AS authorized_by_name
     FROM street_transfers t
     JOIN employees e ON t.employee_id = e.id
     LEFT JOIN employee_work_areas fa ON t.from_work_area_id = fa.id
     LEFT JOIN employee_work_areas ta ON t.to_work_area_id = ta.id
     LEFT JOIN users u ON t.authorized_by = u.id
     WHERE ($1::uuid IS NULL OR t.company_id = $1)
       AND ($2::uuid IS NULL OR e.created_by = $2)
     ORDER BY t.effective_at DESC LIMIT 100`,
    [getCompFilter(user), getSupFilter(user)]
  );
  return rows;
};

exports.createTransfer = async (user, { employeeId, fromWorkAreaId, toWorkAreaId, reason }) => {
  if (!employeeId || !toWorkAreaId) throw new AppError('employeeId and destination street are required.', 400);
  const sessRes = await db.query(
    `SELECT id, work_area_id FROM work_area_tracking_sessions WHERE employee_id = $1 AND status = 'active' ORDER BY started_at DESC LIMIT 1`,
    [employeeId]
  );
  const { rows } = await db.query(
    `INSERT INTO street_transfers
      (company_id, employee_id, session_id, from_work_area_id, to_work_area_id, authorized_by, effective_at, reason, status)
     VALUES ($1,$2,$3,$4,$5,$6,NOW(),$7,'active') RETURNING *`,
    [
      user.company_id, employeeId, sessRes.rows[0]?.id || null,
      fromWorkAreaId || sessRes.rows[0]?.work_area_id || null,
      toWorkAreaId, user.id, reason || 'Temporary operational transfer',
    ]
  );
  return rows[0];
};

exports.endTransfer = async (user, id) => {
  const { rows } = await db.query(
    `UPDATE street_transfers
     SET ended_at = NOW(),
         transfer_minutes = GREATEST(1, ROUND(EXTRACT(EPOCH FROM (NOW() - effective_at)) / 60.0))::int,
         status = 'completed'
     WHERE id = $1 RETURNING *`,
    [id]
  );
  if (!rows[0]) throw new AppError('Transfer record not found.', 404);
  return rows[0];
};

// ─── Breaks (Authorized Break pauses alerts) ────────────────────────────────

exports.getMyActiveBreak = async (user) => {
  if (!user.employee_id) return null;
  const { rows } = await db.query(
    `SELECT * FROM employee_breaks WHERE employee_id = $1 AND ended_at IS NULL ORDER BY started_at DESC LIMIT 1`,
    [user.employee_id]
  );
  return rows[0] || null;
};

exports.startBreak = async (user, { breakType = 'authorized', notes } = {}) => {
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
    `INSERT INTO employee_breaks (employee_id, session_id, break_type, notes) VALUES ($1,$2,$3,$4) RETURNING *`,
    [user.employee_id, sess[0]?.id || null, breakType, notes || null]
  );
  if (sess[0]?.id) {
    await db.query(`UPDATE work_area_tracking_sessions SET gps_state = 'authorized_break', updated_at = NOW() WHERE id = $1`, [sess[0].id]);
  }
  return rows[0];
};

exports.endBreak = async (user) => {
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
  if (rows[0].session_id) {
    await db.query(`UPDATE work_area_tracking_sessions SET gps_state = 'inside', updated_at = NOW() WHERE id = $1`, [rows[0].session_id]);
  }
  return rows[0];
};

// ─── Cleaning Inspections (Pass / Rework / Re-inspection / Uninspected) ──────

exports.listInspections = async (user) => {
  const { rows } = await db.query(
    `SELECT i.*,
            w.route_name AS street_name,
            z.name AS zone_name,
            wd.name AS ward_name,
            TRIM(COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,'')) AS employee_name,
            TRIM(COALESCE(ins.first_name,'') || ' ' || COALESCE(ins.last_name,'')) AS inspector_name
     FROM cleaning_inspections i
     LEFT JOIN employee_work_areas w ON i.work_area_id = w.id
     LEFT JOIN street_zones z ON i.zone_id = z.id
     LEFT JOIN street_wards wd ON i.ward_id = wd.id
     LEFT JOIN employees e ON i.employee_id = e.id
     LEFT JOIN users ins ON i.inspector_id = ins.id
     WHERE ($1::uuid IS NULL OR i.company_id = $1)
       AND ($2::uuid IS NULL OR e.created_by = $2 OR i.inspector_id = $2)
     ORDER BY i.created_at DESC LIMIT 150`,
    [getCompFilter(user), getSupFilter(user)]
  );
  return rows;
};

exports.createInspection = async (user, { workAreaId, zoneId, wardId, segmentCode, employeeId, outcome, notes, reworkNotes, reinspectionOf }) => {
  if (!['pass', 'rework', 'failure'].includes(outcome)) {
    throw new AppError('Outcome must be pass, rework, or failure. Uninspected is assigned automatically when no inspection occurs.', 400);
  }
  const isRework = outcome === 'rework' || outcome === 'failure';
  const { rows } = await db.query(
    `INSERT INTO cleaning_inspections
      (company_id, work_area_id, zone_id, ward_id, segment_code, employee_id, inspector_id,
       outcome, notes, rework_required, rework_notes, reinspection_of, status, closed_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8::text,$9,$10,$11,$12,$13,CASE WHEN $8::text = 'pass' THEN NOW() ELSE NULL END)
     RETURNING *`,
    [
      user.company_id, workAreaId || null, zoneId || null, wardId || null, segmentCode || null,
      employeeId || null, user.id, outcome, notes || null,
      isRework, reworkNotes || null, reinspectionOf || null,
      isRework ? 'rework_open' : 'closed',
    ]
  );

  // If this is a passing re-inspection, close the original rework item
  if (outcome === 'pass' && reinspectionOf) {
    await db.query(`UPDATE cleaning_inspections SET status = 'closed', closed_at = NOW() WHERE id = $1`, [reinspectionOf]);
  }
  return rows[0];
};

// ─── Shift Summary (5-Category Minute Accounting) ───────────────────────────

exports.getShiftSummary = async (user, employeeId, date) => {
  const empId = employeeId === 'me' ? user.employee_id : employeeId;
  if (!empId) throw new AppError('Employee ID is required.', 400);
  return computeShiftSummary(empId, date || getTodayIST());
};

// Delayed sample reconciliation creates a new report revision (PDF Page 8 & 9)
exports.reconcileDelayedSamples = async (user, { employeeId, workDate, verifiedMinutes, reason }) => {
  if (!employeeId || !verifiedMinutes || !reason) {
    throw new AppError('employeeId, verifiedMinutes, and reason are required.', 400);
  }
  const targetDate = workDate || getTodayIST();
  const prev = await computeShiftSummary(employeeId, targetDate);
  const delta = Math.min(Number(verifiedMinutes), prev.unknownMinutes);
  if (delta <= 0) throw new AppError('No unknown minutes remain to verify.', 400);

  const newInside = prev.insideMinutes + delta;
  const newUnknown = Math.max(0, prev.unknownMinutes - delta);

  await db.query(
    `UPDATE work_area_tracking_sessions
     SET inside_minutes = $1, outside_minutes = $2, break_minutes = $3, transfer_minutes = $4, unknown_minutes = $5, updated_at = NOW()
     WHERE employee_id = $6 AND tracking_date = $7::date`,
    [newInside, prev.outsideMinutes, prev.breakMinutes, prev.transferMinutes, newUnknown, employeeId, targetDate]
  );

  const revRes = await db.query(
    `SELECT COALESCE(MAX(revision_number), 0)::int AS max_rev FROM report_revisions WHERE report_code = 'R05' AND work_date = $1::date`,
    [targetDate]
  );
  const nextRev = (revRes.rows[0]?.max_rev || 0) + 1;
  const newSummary = await computeShiftSummary(employeeId, targetDate);

  const { rows } = await db.query(
    `INSERT INTO report_revisions (company_id, report_code, work_date, revision_number, previous_summary, new_summary, reason, changed_by)
     VALUES ($1,'R05',$2::date,$3,$4::jsonb,$5::jsonb,$6,$7) RETURNING *`,
    [user.company_id, targetDate, nextRev, JSON.stringify(prev), JSON.stringify(newSummary), reason, user.id]
  );
  return { revision: rows[0], summary: newSummary };
};

// ─── Disputes, Appeals & Independent Reviewer Self-Decision Block ───────────

exports.listDisputes = async (user) => {
  const role = normalizeRole(user.role);
  const conds = [];
  const params = [];
  const comp = getCompFilter(user);
  if (comp) {
    params.push(comp);
    conds.push(`d.company_id = $${params.length}`);
  }
  if (role === 'EMPLOYEE' && user.employee_id) {
    params.push(user.employee_id);
    conds.push(`d.employee_id = $${params.length}`);
  } else if (getSupFilter(user)) {
    params.push(user.id);
    conds.push(`e.created_by = $${params.length}`);
  }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const { rows } = await db.query(
    `SELECT d.*,
            e.employee_code, e.user_id AS employee_user_id,
            TRIM(COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,'')) AS employee_name,
            TRIM(COALESCE(sup.first_name,'') || ' ' || COALESCE(sup.last_name,'')) AS supervisor_name,
            TRIM(COALESCE(rv.first_name,'') || ' ' || COALESCE(rv.last_name,'')) AS reviewer_name
     FROM attendance_disputes d
     JOIN employees e ON d.employee_id = e.id
     LEFT JOIN users sup ON d.supervisor_user_id = sup.id
     LEFT JOIN users rv ON d.reviewer_id = rv.id
     ${where}
     ORDER BY CASE d.reviewer_decision WHEN 'pending' THEN 0 ELSE 1 END, d.created_at DESC
     LIMIT 150`,
    params
  );
  return rows;
};

exports.createDispute = async (user, { attendanceDate, eventType = 'shift_summary', referenceId, reason }) => {
  if (!user.employee_id) throw new AppError('Employee profile required.', 400);
  if (!reason) throw new AppError('Reason is required.', 400);
  const targetDate = attendanceDate || getTodayIST();
  const snapshot = await computeShiftSummary(user.employee_id, targetDate).catch(() => null);
  const { rows } = await db.query(
    `INSERT INTO attendance_disputes
      (company_id, employee_id, attendance_date, event_type, reference_id, reason, original_snapshot)
     VALUES ($1,$2,$3::date,$4,$5,$6,$7::jsonb) RETURNING *`,
    [user.company_id, user.employee_id, targetDate, eventType, referenceId || null, reason, snapshot ? JSON.stringify(snapshot) : null]
  );
  return rows[0];
};

exports.addSupervisorNote = async (user, id, { supervisorNote }) => {
  if (!supervisorNote) throw new AppError('Supervisor context note is required.', 400);
  const { rows } = await db.query(
    `UPDATE attendance_disputes
     SET supervisor_note = $2, supervisor_user_id = $3, supervisor_noted_at = NOW(), updated_at = NOW()
     WHERE id = $1 RETURNING *`,
    [id, supervisorNote, user.id]
  );
  if (!rows[0]) throw new AppError('Dispute not found.', 404);
  return rows[0];
};

exports.reviewDispute = async (user, id, { supervisorNote, reviewerDecision, reviewerReason, manualCorrectionType }) => {
  const existing = await db.query(
    `SELECT d.*, e.user_id AS employee_user_id FROM attendance_disputes d JOIN employees e ON d.employee_id = e.id WHERE d.id = $1`,
    [id]
  );
  if (!existing.rows[0]) throw new AppError('Dispute not found.', 404);
  const dispute = existing.rows[0];

  // STRICT PDF RULE (Page 3 & 9): ONLY Independent Reviewer (or Super Admin) may decide disputes
  if (reviewerDecision && !isIndependentReviewer(normalizeRole(user.role))) {
    throw new AppError('Only an Independent Reviewer can decide disputes. Supervisors may add context notes instead.', 403);
  }
  // STRICT PDF RULE (Page 3): "A reviewer cannot decide their own case."
  if (reviewerDecision && dispute.employee_user_id === user.id) {
    throw new AppError('Conflict of interest: A reviewer cannot decide their own case.', 403);
  }
  if (reviewerDecision && !reviewerReason) {
    throw new AppError('A decision reason is required to resolve a dispute.', 400);
  }

  const { rows } = await db.query(
    `UPDATE attendance_disputes
     SET supervisor_note = COALESCE($1, supervisor_note),
         reviewer_decision = COALESCE($2, reviewer_decision),
         reviewer_reason = COALESCE($3, reviewer_reason),
         reviewer_id = CASE WHEN $2::text IS NOT NULL THEN $4::uuid ELSE reviewer_id END,
         reviewer_decided_at = CASE WHEN $2::text IS NOT NULL THEN NOW() ELSE reviewer_decided_at END,
         manual_correction_type = COALESCE($5, manual_correction_type),
         updated_at = NOW()
     WHERE id = $6
     RETURNING *`,
    [
      supervisorNote || null,
      reviewerDecision || null,
      reviewerReason || null,
      user.id,
      manualCorrectionType || (reviewerDecision === 'approved' ? 'manual_correction' : null),
      id,
    ]
  );

  // If approved manual correction, mark attendance explicitly as distinguishable from face check-in + log revision
  if (reviewerDecision === 'approved') {
    await db.query(
      `UPDATE attendance SET is_manual_correction = true, verification_source = 'manual_correction', updated_at = NOW()
       WHERE employee_id = $1 AND date = $2::date`,
      [dispute.employee_id, dispute.attendance_date]
    );
    const revRes = await db.query(
      `SELECT COALESCE(MAX(revision_number), 0)::int AS max_rev FROM report_revisions WHERE report_code = 'R15' AND work_date = $1::date`,
      [dispute.attendance_date]
    );
    await db.query(
      `INSERT INTO report_revisions (company_id, report_code, work_date, revision_number, previous_summary, new_summary, reason, changed_by)
       VALUES ($1,'R15',$2::date,$3,$4::jsonb,$5::jsonb,$6,$7)`,
      [
        dispute.company_id, dispute.attendance_date, (revRes.rows[0]?.max_rev || 0) + 1,
        JSON.stringify({ status: 'pending', originalSnapshot: dispute.original_snapshot }),
        JSON.stringify({ status: 'approved', verificationSource: 'manual_correction', decision: reviewerDecision }),
        reviewerReason, user.id,
      ]
    );
  }
  return rows[0];
};

exports.appealDispute = async (user, id, { appealReason }) => {
  if (!appealReason) throw new AppError('Appeal reason is required.', 400);
  const { rows } = await db.query(
    `UPDATE attendance_disputes
     SET appealed = true, appeal_reason = $3, appealed_at = NOW(), reviewer_decision = 'pending', updated_at = NOW()
     WHERE id = $1 AND employee_id = $2 RETURNING *`,
    [id, user.employee_id, appealReason]
  );
  if (!rows[0]) throw new AppError('Dispute not found.', 404);
  return rows[0];
};

// ─── Report Schedule & Revisions ────────────────────────────────────────────

exports.getReportSchedules = async (user) => {
  const { rows } = await db.query(
    `SELECT * FROM report_schedule_runs
     WHERE ($1::uuid IS NULL OR company_id = $1)
     ORDER BY run_at DESC LIMIT 30`,
    [getCompFilter(user)]
  );
  return { slots: SCHEDULE_SLOTS, runs: rows };
};

exports.runReportSchedule = async (user, { scheduleSlot, workDate }) => {
  const slotObj = SCHEDULE_SLOTS.find((s) => s.slot === scheduleSlot);
  if (!slotObj) throw new AppError('Invalid schedule slot.', 400);
  const targetDate = workDate || getTodayIST();
  const team = await exports.getMyTeam(user, { date: targetDate });
  const summary = {
    slot: scheduleSlot,
    workDate: targetDate,
    totalAssigned: team.length,
    checkedIn: team.filter((m) => m.attendance_id).length,
    trackingPending: team.filter((m) => m.roster_state === 'tracking_pending').length,
    onLeave: team.filter((m) => m.roster_state === 'on_leave').length,
    missingStarts: team.filter((m) => m.roster_state === 'missing_start').length,
  };
  const { rows } = await db.query(
    `INSERT INTO report_schedule_runs (company_id, schedule_slot, work_date, status, triggered_by, summary)
     VALUES ($1,$2,$3::date,'completed',$4,$5::jsonb) RETURNING *`,
    [user.company_id, scheduleSlot, targetDate, user.id, JSON.stringify(summary)]
  );
  return rows[0];
};

exports.listReportRevisions = async (user, { reportCode } = {}) => {
  const { rows } = await db.query(
    `SELECT rr.*,
            TRIM(COALESCE(u.first_name,'') || ' ' || COALESCE(u.last_name,'')) AS changed_by_name
     FROM report_revisions rr
     LEFT JOIN users u ON rr.changed_by = u.id
     WHERE ($1::uuid IS NULL OR rr.company_id = $1)
       AND ($2::text IS NULL OR rr.report_code = $2)
     ORDER BY rr.created_at DESC LIMIT 100`,
    [getCompFilter(user), reportCode || null]
  );
  return rows;
};

// ─── ALL 18 REPORTS (R01–R18) with Real Queries, Filters, PDF & Excel ──────

exports.getReport = async (user, query = {}) => {
  const code = String(query.code || 'R01').toUpperCase();
  const meta = REPORT_DIRECTORY.find((r) => r.code === code) || REPORT_DIRECTORY[0];
  const sDate = query.startDate || getTodayIST();
  const eDate = query.endDate || sDate;
  const comp = getCompFilter(user);
  const sup = getSupFilter(user) || query.supervisorId || null;
  const empFilter = query.employeeId || null;
  const zoneFilter = query.zoneId || null;
  const wardFilter = query.wardId || null;
  const streetFilter = query.streetId || null;
  const shiftFilter = query.shift || null;

  // Privacy check: R08 on-demand shift movement history restricted to authorized management/super-admin/reviewer
  const role = normalizeRole(user.role);
  if (code === 'R08' && !(isSuperAdmin(role) || isCompanyAdmin(role) || isTrackerAdmin(role) || isIndependentReviewer(role) || user.has_tracker_admin_access)) {
    throw new AppError('R08 Shift movement history is restricted to authorized reviewers and administrators.', 403);
  }

  let columns = [];
  let rows = [];

  switch (code) {
    case 'R01': { // Daily attendance and roster reconciliation
      columns = ['employee_code', 'employee_name', 'shift', 'zone_name', 'ward_name', 'street_name', 'check_in', 'check_out', 'verification_source', 'status'];
      const r = await db.query(
        `SELECT e.employee_code,
                TRIM(COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,'')) AS employee_name,
                COALESCE(sr.shift_name, 'Morning') AS shift,
                COALESCE(z.name, '—') AS zone_name,
                COALESCE(wd.name, '—') AS ward_name,
                COALESCE(w.route_name, '—') AS street_name,
                COALESCE(a.check_in::text, '—') AS check_in,
                COALESCE(a.check_out::text, '—') AS check_out,
                COALESCE(a.verification_source, '—') AS verification_source,
                CASE WHEN sr.is_leave THEN 'Approved Leave'
                     WHEN a.is_manual_correction THEN 'Manual Correction'
                     WHEN a.check_in IS NOT NULL THEN COALESCE(a.status::text, 'Present')
                     ELSE 'Missing Start' END AS status
         FROM employees e
         LEFT JOIN LATERAL (
           SELECT * FROM street_rosters x WHERE x.employee_id = e.id AND x.start_date <= $2::date AND (x.end_date IS NULL OR x.end_date >= $1::date)
           ORDER BY CASE WHEN x.roster_type='temporary' THEN 0 ELSE 1 END LIMIT 1
         ) sr ON true
         LEFT JOIN employee_work_areas w ON sr.work_area_id = w.id
         LEFT JOIN street_zones z ON sr.zone_id = z.id
         LEFT JOIN street_wards wd ON sr.ward_id = wd.id
         LEFT JOIN attendance a ON a.employee_id = e.id AND a.date BETWEEN $1::date AND $2::date AND a.deleted_at IS NULL
         WHERE e.deleted_at IS NULL AND e.status = 'active'
           AND ($3::uuid IS NULL OR e.company_id = $3)
           AND ($4::uuid IS NULL OR sr.supervisor_id = $4 OR e.created_by = $4)
           AND ($5::uuid IS NULL OR e.id = $5)
           AND ($6::uuid IS NULL OR sr.zone_id = $6)
           AND ($7::uuid IS NULL OR sr.ward_id = $7)
           AND ($8::uuid IS NULL OR sr.work_area_id = $8)
           AND ($9::text IS NULL OR sr.shift_name = $9)
         ORDER BY e.employee_code ASC LIMIT 300`,
        [sDate, eDate, comp, sup, empFilter, zoneFilter, wardFilter, streetFilter, shiftFilter]
      );
      rows = r.rows;
      break;
    }
    case 'R02': { // Missing starts and confirmed absences
      columns = ['employee_code', 'employee_name', 'zone_name', 'ward_name', 'street_name', 'shift_start', 'category'];
      const r = await db.query(
        `SELECT e.employee_code,
                TRIM(COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,'')) AS employee_name,
                COALESCE(z.name, '—') AS zone_name, COALESCE(wd.name, '—') AS ward_name,
                COALESCE(w.route_name, '—') AS street_name, COALESCE(sr.shift_start, '08:00') AS shift_start,
                CASE WHEN sr.is_leave THEN 'Approved Leave'
                     WHEN EXISTS(SELECT 1 FROM attendance_disputes d WHERE d.employee_id=e.id AND d.attendance_date=$1::date AND d.reviewer_decision='pending') THEN 'Awaiting Review'
                     ELSE 'Missing Start' END AS category
         FROM employees e
         LEFT JOIN street_rosters sr ON sr.employee_id = e.id AND sr.start_date <= $1::date AND (sr.end_date IS NULL OR sr.end_date >= $1::date)
         LEFT JOIN employee_work_areas w ON sr.work_area_id = w.id
         LEFT JOIN street_zones z ON sr.zone_id = z.id
         LEFT JOIN street_wards wd ON sr.ward_id = wd.id
         LEFT JOIN attendance a ON a.employee_id = e.id AND a.date = $1::date AND a.deleted_at IS NULL
         WHERE e.deleted_at IS NULL AND e.status = 'active' AND a.check_in IS NULL
           AND ($2::uuid IS NULL OR e.company_id = $2)
           AND ($3::uuid IS NULL OR e.id = $3)
         ORDER BY e.employee_code ASC LIMIT 200`,
        [sDate, comp, empFilter]
      );
      rows = r.rows;
      break;
    }
    case 'R03': { // Late starts and grace periods
      columns = ['employee_code', 'employee_name', 'date', 'scheduled_start', 'actual_check_in', 'grace_minutes', 'status'];
      const r = await db.query(
        `SELECT e.employee_code,
                TRIM(COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,'')) AS employee_name,
                a.date::text AS date,
                COALESCE(sr.shift_start, '08:00') AS scheduled_start,
                COALESCE(a.check_in::text, '—') AS actual_check_in,
                COALESCE(a.grace_minutes, 15) AS grace_minutes,
                CASE WHEN a.check_in > (COALESCE(sr.shift_start,'08:00')::time + make_interval(mins => COALESCE(a.grace_minutes, 15))) THEN 'Late' ELSE 'Within Grace' END AS status
         FROM attendance a
         JOIN employees e ON a.employee_id = e.id
         LEFT JOIN street_rosters sr ON sr.employee_id = e.id AND sr.start_date <= a.date AND (sr.end_date IS NULL OR sr.end_date >= a.date)
         WHERE a.date BETWEEN $1::date AND $2::date AND a.check_in IS NOT NULL
           AND ($3::uuid IS NULL OR e.company_id = $3)
           AND ($4::uuid IS NULL OR e.id = $4)
         ORDER BY a.date DESC, e.employee_code ASC LIMIT 200`,
        [sDate, eDate, comp, empFilter]
      );
      rows = r.rows;
      break;
    }
    case 'R04': { // Early checkout and missing stop receipts
      columns = ['employee_code', 'employee_name', 'date', 'check_in', 'check_out', 'session_status', 'stop_flag'];
      const r = await db.query(
        `SELECT e.employee_code,
                TRIM(COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,'')) AS employee_name,
                s.tracking_date::text AS date,
                COALESCE(a.check_in::text, '—') AS check_in,
                COALESCE(a.check_out::text, '—') AS check_out,
                s.status AS session_status,
                CASE WHEN s.stop_receipt_missing OR (s.status='active' AND s.tracking_date < CURRENT_DATE) THEN 'Missing Stop Receipt'
                     WHEN s.is_early_checkout THEN 'Early Checkout'
                     ELSE 'Normal Stop' END AS stop_flag
         FROM work_area_tracking_sessions s
         JOIN employees e ON s.employee_id = e.id
         LEFT JOIN attendance a ON a.employee_id = e.id AND a.date = s.tracking_date
         WHERE s.tracking_date BETWEEN $1::date AND $2::date
           AND ($3::uuid IS NULL OR e.company_id = $3)
         ORDER BY s.tracking_date DESC LIMIT 200`,
        [sDate, eDate, comp]
      );
      rows = r.rows;
      break;
    }
    case 'R05': { // Eight-hour work summary (5 mutually exclusive categories!)
      columns = ['employee_code', 'employee_name', 'date', 'inside_min', 'outside_min', 'break_min', 'transfer_min', 'unknown_min', 'target_min', 'short_min'];
      const r = await db.query(
        `SELECT e.id, e.employee_code,
                TRIM(COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,'')) AS employee_name
         FROM employees e
         WHERE e.deleted_at IS NULL AND e.status = 'active'
           AND ($1::uuid IS NULL OR e.company_id = $1)
           AND ($2::uuid IS NULL OR e.id = $2)
         ORDER BY e.employee_code ASC LIMIT 100`,
        [comp, empFilter]
      );
      for (const emp of r.rows) {
        const sum = await computeShiftSummary(emp.id, sDate);
        rows.push({
          employee_code: emp.employee_code,
          employee_name: emp.employee_name,
          date: sDate,
          inside_min: sum.insideMinutes,
          outside_min: sum.outsideMinutes,
          break_min: sum.breakMinutes,
          transfer_min: sum.transferMinutes,
          unknown_min: sum.unknownMinutes,
          target_min: sum.targetMinutes,
          short_min: sum.shortMinutes,
        });
      }
      break;
    }
    case 'R06': { // Confirmed outside-street incidents
      columns = ['employee_code', 'employee_name', 'route_name', 'exit_time', 'return_time', 'duration_minutes', 'readings_count', 'span_seconds', 'incident_status', 'ack_note'];
      const r = await db.query(
        `SELECT e.employee_code,
                TRIM(COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,'')) AS employee_name,
                COALESCE(ex.route_name, '—') AS route_name,
                ex.exit_time, ex.return_time, ex.duration_minutes,
                COALESCE(ex.readings_count, 1) AS readings_count,
                COALESCE(ex.span_seconds, 0) AS span_seconds,
                COALESCE(ex.incident_status, 'open') AS incident_status,
                COALESCE(ex.ack_note, ex.reason_category, '—') AS ack_note
         FROM work_area_exits ex
         JOIN employees e ON ex.employee_id = e.id
         WHERE ex.exit_date BETWEEN $1::date AND $2::date
           AND ($3::uuid IS NULL OR e.company_id = $3)
           AND ($4::uuid IS NULL OR e.id = $4)
         ORDER BY ex.exit_time DESC LIMIT 200`,
        [sDate, eDate, comp, empFilter]
      );
      rows = r.rows;
      break;
    }
    case 'R07': { // Signal loss and delayed updates
      columns = ['employee_code', 'employee_name', 'date', 'gps_state', 'last_ping_at', 'last_reliable_gps_at', 'unreliable_samples', 'delayed_syncs'];
      const r = await db.query(
        `SELECT e.employee_code,
                TRIM(COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,'')) AS employee_name,
                s.tracking_date::text AS date,
                s.gps_state, s.last_ping_at, s.last_reliable_gps_at,
                (SELECT COUNT(*)::int FROM employee_location_logs l WHERE l.session_id = s.id AND l.is_reliable = false) AS unreliable_samples,
                (SELECT COUNT(*)::int FROM employee_location_logs l WHERE l.session_id = s.id AND l.is_delayed_sync = true) AS delayed_syncs
         FROM work_area_tracking_sessions s
         JOIN employees e ON s.employee_id = e.id
         WHERE s.tracking_date BETWEEN $1::date AND $2::date
           AND ($3::uuid IS NULL OR e.company_id = $3)
         ORDER BY s.last_ping_at DESC NULLS LAST LIMIT 200`,
        [sDate, eDate, comp]
      );
      rows = r.rows;
      break;
    }
    case 'R08': { // Shift movement history on demand (authorized users only)
      columns = ['employee_code', 'employee_name', 'recorded_at', 'latitude', 'longitude', 'accuracy', 'distance_from_area_m', 'is_outside', 'is_delayed_sync'];
      const r = await db.query(
        `SELECT e.employee_code,
                TRIM(COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,'')) AS employee_name,
                l.recorded_at, l.latitude, l.longitude, l.accuracy, l.distance_from_area_m, l.is_outside, l.is_delayed_sync
         FROM employee_location_logs l
         JOIN employees e ON l.employee_id = e.id
         WHERE l.recorded_at::date BETWEEN $1::date AND $2::date
           AND ($3::uuid IS NULL OR e.company_id = $3)
           AND ($4::uuid IS NULL OR e.id = $4)
         ORDER BY l.recorded_at DESC LIMIT 300`,
        [sDate, eDate, comp, empFilter]
      );
      rows = r.rows;
      break;
    }
    case 'R09': { // Supervisor workload and follow-up
      columns = ['supervisor_name', 'assigned_employees', 'handoffs_confirmed', 'open_alerts', 'acknowledged_alerts', 'escalated_alerts'];
      const r = await db.query(
        `SELECT TRIM(COALESCE(u.first_name,'') || ' ' || COALESCE(u.last_name,'')) AS supervisor_name,
                COUNT(DISTINCT sr.employee_id)::int AS assigned_employees,
                (SELECT COUNT(*)::int FROM attendance_handoffs h WHERE h.supervisor_user_id = u.id AND h.work_date BETWEEN $1::date AND $2::date) AS handoffs_confirmed,
                (SELECT COUNT(*)::int FROM work_area_exits ex WHERE ex.incident_status = 'open' AND ex.exit_date BETWEEN $1::date AND $2::date) AS open_alerts,
                (SELECT COUNT(*)::int FROM work_area_exits ex WHERE ex.acknowledged_by = u.id AND ex.exit_date BETWEEN $1::date AND $2::date) AS acknowledged_alerts,
                (SELECT COUNT(*)::int FROM work_area_exits ex WHERE ex.escalated_to_reviewer = true AND ex.exit_date BETWEEN $1::date AND $2::date) AS escalated_alerts
         FROM users u
         JOIN roles rl ON u.role_id = rl.id
         LEFT JOIN street_rosters sr ON sr.supervisor_id = u.id
         WHERE UPPER(REPLACE(rl.name,' ','_')) IN ('SUPERVISOR','BRANCH_ADMIN','TRACKER_ADMIN','ADMIN')
           AND ($3::uuid IS NULL OR u.company_id = $3)
         GROUP BY u.id, u.first_name, u.last_name
         ORDER BY assigned_employees DESC LIMIT 100`,
        [sDate, eDate, comp]
      );
      rows = r.rows;
      break;
    }
    case 'R10': { // Street staffing and observed coverage
      columns = ['street_name', 'zone_name', 'ward_name', 'assigned_count', 'active_tracking', 'inspection_status'];
      const r = await db.query(
        `SELECT w.route_name AS street_name,
                COALESCE(z.name, '—') AS zone_name,
                COALESCE(wd.name, '—') AS ward_name,
                (SELECT COUNT(DISTINCT sr.employee_id)::int FROM street_rosters sr WHERE sr.work_area_id = w.id AND sr.start_date <= $1::date AND (sr.end_date IS NULL OR sr.end_date >= $1::date)) AS assigned_count,
                (SELECT COUNT(*)::int FROM work_area_tracking_sessions s WHERE s.work_area_id = w.id AND s.tracking_date = $1::date) AS active_tracking,
                COALESCE((SELECT ci.outcome FROM cleaning_inspections ci WHERE ci.work_area_id = w.id AND ci.inspection_date = $1::date ORDER BY ci.created_at DESC LIMIT 1), 'Uninspected') AS inspection_status
         FROM employee_work_areas w
         LEFT JOIN street_zones z ON w.zone_id = z.id
         LEFT JOIN street_wards wd ON w.ward_id = wd.id
         WHERE w.is_active = true AND ($2::uuid IS NULL OR w.company_id = $2)
         ORDER BY w.route_name ASC LIMIT 200`,
        [sDate, comp]
      );
      rows = r.rows;
      break;
    }
    case 'R11': { // Ward attendance and staffing
      columns = ['ward_name', 'zone_name', 'assigned', 'present', 'missing_start'];
      const r = await db.query(
        `SELECT wd.name AS ward_name,
                COALESCE(z.name, '—') AS zone_name,
                COUNT(DISTINCT sr.employee_id)::int AS assigned,
                COUNT(DISTINCT a.employee_id) FILTER (WHERE a.check_in IS NOT NULL)::int AS present,
                COUNT(DISTINCT sr.employee_id) FILTER (WHERE a.check_in IS NULL)::int AS missing_start
         FROM street_wards wd
         LEFT JOIN street_zones z ON wd.zone_id = z.id
         LEFT JOIN street_rosters sr ON sr.ward_id = wd.id AND sr.start_date <= $1::date AND (sr.end_date IS NULL OR sr.end_date >= $1::date)
         LEFT JOIN attendance a ON a.employee_id = sr.employee_id AND a.date = $1::date AND a.deleted_at IS NULL
         WHERE ($2::uuid IS NULL OR wd.company_id = $2)
         GROUP BY wd.id, wd.name, z.name ORDER BY wd.name ASC`,
        [sDate, comp]
      );
      rows = r.rows;
      break;
    }
    case 'R12': { // Zone workforce and staffing
      columns = ['zone_name', 'wards', 'assigned', 'present', 'missing_start'];
      const r = await db.query(
        `SELECT z.name AS zone_name,
                (SELECT COUNT(*)::int FROM street_wards wd WHERE wd.zone_id = z.id) AS wards,
                COUNT(DISTINCT sr.employee_id)::int AS assigned,
                COUNT(DISTINCT a.employee_id) FILTER (WHERE a.check_in IS NOT NULL)::int AS present,
                COUNT(DISTINCT sr.employee_id) FILTER (WHERE a.check_in IS NULL)::int AS missing_start
         FROM street_zones z
         LEFT JOIN street_rosters sr ON sr.zone_id = z.id AND sr.start_date <= $1::date AND (sr.end_date IS NULL OR sr.end_date >= $1::date)
         LEFT JOIN attendance a ON a.employee_id = sr.employee_id AND a.date = $1::date AND a.deleted_at IS NULL
         WHERE ($2::uuid IS NULL OR z.company_id = $2)
         GROUP BY z.id, z.name ORDER BY z.name ASC`,
        [sDate, comp]
      );
      rows = r.rows;
      break;
    }
    case 'R13': { // Verification results by reason
      columns = ['verification_source', 'record_count', 'reason_sample'];
      const r = await db.query(
        `SELECT COALESCE(a.verification_source, 'face_self') AS verification_source,
                COUNT(*)::int AS record_count,
                CASE WHEN a.verification_source = 'manual_correction' THEN 'Approved reviewer exception'
                     WHEN a.verification_source = 'supervisor_scan' THEN 'Supervisor 1:many live match'
                     ELSE 'Employee 1:1 live face check' END AS reason_sample
         FROM attendance a
         JOIN employees e ON a.employee_id = e.id
         WHERE a.date BETWEEN $1::date AND $2::date AND ($3::uuid IS NULL OR e.company_id = $3)
         GROUP BY a.verification_source`,
        [sDate, eDate, comp]
      );
      rows = r.rows;
      break;
    }
    case 'R14': { // Exceptions for independent review
      columns = ['employee_code', 'employee_name', 'attendance_date', 'event_type', 'reason', 'supervisor_note', 'reviewer_decision', 'appealed'];
      const r = await db.query(
        `SELECT e.employee_code,
                TRIM(COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,'')) AS employee_name,
                d.attendance_date::text AS attendance_date, d.event_type, d.reason,
                COALESCE(d.supervisor_note, '—') AS supervisor_note,
                d.reviewer_decision, d.appealed
         FROM attendance_disputes d
         JOIN employees e ON d.employee_id = e.id
         WHERE ($1::uuid IS NULL OR d.company_id = $1)
         ORDER BY d.created_at DESC LIMIT 200`,
        [comp]
      );
      rows = r.rows;
      break;
    }
    case 'R15': { // Manual corrections and approvals
      columns = ['employee_code', 'employee_name', 'attendance_date', 'manual_correction_type', 'reviewer_name', 'reviewer_decision', 'reviewer_reason'];
      const r = await db.query(
        `SELECT e.employee_code,
                TRIM(COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,'')) AS employee_name,
                d.attendance_date::text AS attendance_date,
                COALESCE(d.manual_correction_type, 'manual_correction') AS manual_correction_type,
                COALESCE(TRIM(COALESCE(rv.first_name,'') || ' ' || COALESCE(rv.last_name,'')), '—') AS reviewer_name,
                d.reviewer_decision,
                COALESCE(d.reviewer_reason, '—') AS reviewer_reason
         FROM attendance_disputes d
         JOIN employees e ON d.employee_id = e.id
         LEFT JOIN users rv ON d.reviewer_id = rv.id
         WHERE d.reviewer_decision IN ('approved', 'rejected')
           AND ($1::uuid IS NULL OR d.company_id = $1)
         ORDER BY d.reviewer_decided_at DESC NULLS LAST LIMIT 200`,
        [comp]
      );
      rows = r.rows;
      break;
    }
    case 'R16': { // Device approvals and revocations
      columns = ['employee_code', 'employee_name', 'device_name', 'device_role', 'event_type', 'reason', 'created_at'];
      const r = await db.query(
        `SELECT COALESCE(e.employee_code, '—') AS employee_code,
                COALESCE(TRIM(COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,'')), '—') AS employee_name,
                ev.device_name, ev.device_role, ev.event_type, COALESCE(ev.reason, '—') AS reason, ev.created_at
         FROM device_approval_events ev
         LEFT JOIN employees e ON ev.employee_id = e.id
         WHERE ($1::uuid IS NULL OR ev.company_id = $1)
         ORDER BY ev.created_at DESC LIMIT 200`,
        [comp]
      );
      rows = r.rows;
      break;
    }
    case 'R17': { // Monthly attendance summary
      const monthStart = moment.tz(sDate, 'YYYY-MM-DD', TZ).startOf('month').format('YYYY-MM-DD');
      const monthEnd = moment.tz(sDate, 'YYYY-MM-DD', TZ).endOf('month').format('YYYY-MM-DD');
      columns = ['employee_code', 'employee_name', 'approved_present_days', 'manual_corrections', 'unresolved_disputes'];
      const r = await db.query(
        `SELECT e.employee_code,
                TRIM(COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,'')) AS employee_name,
                COUNT(a.id) FILTER (WHERE a.check_in IS NOT NULL AND NOT COALESCE(a.is_manual_correction, false))::int AS approved_present_days,
                COUNT(a.id) FILTER (WHERE COALESCE(a.is_manual_correction, false))::int AS manual_corrections,
                (SELECT COUNT(*)::int FROM attendance_disputes d WHERE d.employee_id = e.id AND d.reviewer_decision = 'pending' AND d.attendance_date BETWEEN $1::date AND $2::date) AS unresolved_disputes
         FROM employees e
         LEFT JOIN attendance a ON a.employee_id = e.id AND a.date BETWEEN $1::date AND $2::date AND a.deleted_at IS NULL
         WHERE e.deleted_at IS NULL AND e.status = 'active'
           AND ($3::uuid IS NULL OR e.company_id = $3)
         GROUP BY e.id, e.employee_code, e.first_name, e.last_name
         ORDER BY e.employee_code ASC LIMIT 300`,
        [monthStart, monthEnd, comp]
      );
      rows = r.rows;
      break;
    }
    case 'R18': { // Cleaning inspections and rework (shows Uninspected for streets with no inspection!)
      columns = ['street_name', 'zone_name', 'ward_name', 'inspection_date', 'inspector_name', 'outcome', 'status', 'notes'];
      const r = await db.query(
        `SELECT w.route_name AS street_name,
                COALESCE(z.name, '—') AS zone_name,
                COALESCE(wd.name, '—') AS ward_name,
                COALESCE(ci.inspection_date::text, $1) AS inspection_date,
                COALESCE(TRIM(COALESCE(ins.first_name,'') || ' ' || COALESCE(ins.last_name,'')), '—') AS inspector_name,
                COALESCE(ci.outcome, 'Uninspected') AS outcome,
                COALESCE(ci.status, 'uninspected') AS status,
                COALESCE(ci.notes, 'GPS visit alone cannot give a passing result') AS notes
         FROM employee_work_areas w
         LEFT JOIN street_zones z ON w.zone_id = z.id
         LEFT JOIN street_wards wd ON w.ward_id = wd.id
         LEFT JOIN cleaning_inspections ci ON ci.work_area_id = w.id
         LEFT JOIN users ins ON ci.inspector_id = ins.id
         WHERE w.is_active = true AND ($2::uuid IS NULL OR w.company_id = $2)
         ORDER BY ci.created_at DESC NULLS LAST, w.route_name ASC LIMIT 200`,
        [sDate, comp]
      );
      rows = r.rows;
      break;
    }
    default:
      throw new AppError(`Unknown report code: ${code}`, 400);
  }

  // Get latest revision number for this report
  const revRes = await db.query(
    `SELECT COALESCE(MAX(revision_number), 1)::int AS rev FROM report_revisions WHERE report_code = $1 AND work_date = $2::date`,
    [code, sDate]
  );

  return {
    directory: REPORT_DIRECTORY,
    code,
    name: meta.name,
    category: meta.category,
    sensitive: meta.sensitive,
    period: { startDate: sDate, endDate: eDate },
    revision: revRes.rows[0]?.rev || 1,
    privacyNotice: code === 'R08'
      ? 'Authorized on-demand movement history. Do not redistribute outside review scope.'
      : 'Routine export: face templates, photos, and precise GPS location trails are excluded.',
    columns,
    rows,
  };
};

exports.exportReportFile = async (user, query, format = 'excel') => {
  const data = await exports.getReport(user, query);
  const safeRows = data.rows.map((row) => {
    const out = {};
    for (const col of data.columns) {
      out[col] = row[col] === null || row[col] === undefined ? '' : String(row[col]);
    }
    return out;
  });

  if (format === 'excel' || format === 'xlsx') {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(safeRows.length ? safeRows : [{ Notice: 'No records for selected filters' }]);
    XLSX.utils.book_append_sheet(wb, ws, data.code);
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    return {
      buffer,
      mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      filename: `Siddhivinayak_${data.code}_${data.period.startDate}_rev${data.revision}.xlsx`,
    };
  }

  // PDF generation using pdfkit (dynamic column widths, measured row heights, zero overlap)
  return new Promise((resolve, reject) => {
    const margin = 32;
    const doc = new PDFDocument({ margin, size: 'A4', layout: 'landscape', bufferPages: true });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve({
      buffer: Buffer.concat(chunks),
      mime: 'application/pdf',
      filename: `Siddhivinayak_${data.code}_${data.period.startDate}_rev${data.revision}.pdf`,
    }));
    doc.on('error', reject);

    const pageWidth = doc.page.width - margin * 2;
    const pageBottom = doc.page.height - margin - 18;
    const cols = data.columns && data.columns.length ? data.columns : ['notice'];
    const rowsToPrint = safeRows.slice(0, 500);
    const padX = 4;
    const padY = 4;

    // Header title block
    doc.font('Helvetica-Bold').fontSize(15).fillColor('#064e3b')
      .text(`Siddhivinayak Group — ${data.code}: ${data.name}`, margin, margin, { width: pageWidth });
    doc.font('Helvetica').fontSize(8.5).fillColor('#475569')
      .text(`Period: ${data.period.startDate} to ${data.period.endDate}  |  Revision: v${data.revision}  |  Generated: ${moment().tz(TZ).format('DD MMM YYYY HH:mm')} IST  |  Rows: ${safeRows.length}`, margin, doc.y + 2, { width: pageWidth });
    if (data.privacyNotice) {
      doc.font('Helvetica').fontSize(7.5).fillColor('#b45309')
        .text(data.privacyNotice, margin, doc.y + 2, { width: pageWidth });
    }

    // Proportional column widths based on header & sample cell content
    const fontSize = cols.length > 10 ? 6.5 : 7.2;
    const hdrFontSize = cols.length > 10 ? 6.5 : 7;
    const labels = cols.map((c) => c.replace(/_/g, ' ').toUpperCase());

    const weights = cols.map((col, idx) => {
      let maxLen = Math.min(28, Math.max(8, labels[idx].length));
      for (const r of rowsToPrint.slice(0, 60)) {
        const len = String(r[col] || '').length;
        if (len > maxLen) maxLen = Math.min(34, len);
      }
      // Slightly tighten long column names while keeping text-heavy fields spacious
      return Math.max(8, Math.min(34, maxLen));
    });
    const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
    let colWidths = weights.map((w) => (w / totalWeight) * pageWidth);
    const minColW = Math.min(48, pageWidth / cols.length);
    colWidths = colWidths.map((w) => Math.max(minColW, w));
    const sumW = colWidths.reduce((a, b) => a + b, 0);
    colWidths = colWidths.map((w) => (w / sumW) * pageWidth);

    const colXs = [];
    let curX = margin;
    for (const w of colWidths) {
      colXs.push(curX);
      curX += w;
    }

    let y = doc.y + 10;

    const drawTableHeader = () => {
      doc.font('Helvetica-Bold').fontSize(hdrFontSize);
      let hdrH = 14;
      cols.forEach((col, i) => {
        const h = doc.heightOfString(labels[i], { width: colWidths[i] - padX * 2, lineGap: 1 });
        if (h + padY * 2 > hdrH) hdrH = h + padY * 2;
      });

      doc.save().rect(margin, y, pageWidth, hdrH).fill('#0f172a').restore();
      doc.font('Helvetica-Bold').fontSize(hdrFontSize).fillColor('#ffffff');
      cols.forEach((col, i) => {
        doc.text(labels[i], colXs[i] + padX, y + padY, {
          width: colWidths[i] - padX * 2,
          lineGap: 1,
        });
      });
      y += hdrH;
    };

    drawTableHeader();

    rowsToPrint.forEach((row, rIdx) => {
      doc.font('Helvetica').fontSize(fontSize);
      const cellTexts = cols.map((col) => {
        const v = row[col];
        return v === null || v === undefined || String(v).trim() === '' ? '—' : String(v).trim();
      });

      let rowH = 14;
      cols.forEach((col, i) => {
        const h = doc.heightOfString(cellTexts[i], { width: colWidths[i] - padX * 2, lineGap: 1.2 });
        if (h + padY * 2 > rowH) rowH = h + padY * 2;
      });

      if (y + rowH > pageBottom) {
        doc.addPage({ size: 'A4', layout: 'landscape', margin });
        y = margin;
        drawTableHeader();
        doc.font('Helvetica').fontSize(fontSize);
      }

      if (rIdx % 2 === 1) {
        doc.save().rect(margin, y, pageWidth, rowH).fill('#f8fafc').restore();
      }
      doc.save()
        .moveTo(margin, y + rowH)
        .lineTo(margin + pageWidth, y + rowH)
        .lineWidth(0.4)
        .strokeColor('#cbd5e1')
        .stroke()
        .restore();

      doc.fillColor('#1e293b');
      cols.forEach((col, i) => {
        doc.text(cellTexts[i], colXs[i] + padX, y + padY, {
          width: colWidths[i] - padX * 2,
          lineGap: 1.2,
        });
      });

      y += rowH;
    });

    if (safeRows.length === 0) {
      doc.font('Helvetica').fontSize(10).fillColor('#64748b')
        .text('No records found for the selected filters.', margin, y + 14, { width: pageWidth });
    } else if (safeRows.length > rowsToPrint.length) {
      doc.font('Helvetica-Oblique').fontSize(7.5).fillColor('#64748b')
        .text(`Showing first ${rowsToPrint.length} of ${safeRows.length} rows. Export Excel for the complete dataset.`, margin, y + 8, { width: pageWidth });
    }

    // Add page footers cleanly without triggering auto-page-breaks
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const savedBottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      const fy = doc.page.height - margin + 4;
      doc.font('Helvetica').fontSize(7).fillColor('#64748b')
        .text(`Siddhivinayak Group Field Operations  •  ${data.code} (v${data.revision})`, margin, fy, { width: pageWidth / 2, lineBreak: false });
      doc.text(`Page ${i + 1} of ${range.count}`, margin + pageWidth / 2, fy, { width: pageWidth / 2, align: 'right', lineBreak: false });
      doc.page.margins.bottom = savedBottom;
    }

    doc.end();
  });
};

exports.ensureSchema = async () => {};
