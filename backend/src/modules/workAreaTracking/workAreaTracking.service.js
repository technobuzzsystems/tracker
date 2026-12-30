const db = require('../../config/database');
const crypto = require('crypto');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const AppError = require('../../utils/AppError');
const moment = require('moment-timezone');
const { isSuperAdmin, isCompanyAdmin, isBranchAdmin, isTrackerAdmin, normalizeRole } = require('../../utils/roleUtils');
const { ensureFaceAndSessionSchema, logFaceAttempt, checkAndClaimActiveSession, clearActiveSession } = require('../../utils/faceLogs');
const liveScan = require('../faceAttendance/liveScan');

const TZ = process.env.TZ || 'Asia/Kolkata';

let schemaEnsured = false;

async function ensureWorkAreaTrackingSchema() {
  if (schemaEnsured) return;
  await db.query(`
    CREATE TABLE IF NOT EXISTS employee_work_areas (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      company_id UUID,
      branch_id UUID,
      route_name VARCHAR(255) NOT NULL,
      description TEXT,
      latitude NUMERIC(10, 7) NOT NULL,
      longitude NUMERIC(10, 7) NOT NULL,
      radius_m INTEGER NOT NULL DEFAULT 250,
      waypoints JSONB NOT NULL DEFAULT '[]'::jsonb,
      is_active BOOLEAN NOT NULL DEFAULT true,
      created_by UUID,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_ewa_employee ON employee_work_areas(employee_id);
    CREATE INDEX IF NOT EXISTS idx_ewa_company ON employee_work_areas(company_id);
    CREATE INDEX IF NOT EXISTS idx_ewa_branch ON employee_work_areas(branch_id);

    CREATE TABLE IF NOT EXISTS employee_registered_devices (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      employee_id UUID NOT NULL UNIQUE REFERENCES employees(id) ON DELETE CASCADE,
      device_id VARCHAR(180) NOT NULL,
      device_name VARCHAR(255),
      device_platform VARCHAR(120),
      user_agent TEXT,
      first_registered_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      last_seen_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      updated_by UUID
    );
    CREATE INDEX IF NOT EXISTS idx_erd_employee ON employee_registered_devices(employee_id);

    CREATE TABLE IF NOT EXISTS work_area_tracking_sessions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      user_id UUID,
      company_id UUID,
      branch_id UUID,
      work_area_id UUID REFERENCES employee_work_areas(id) ON DELETE SET NULL,
      route_mode VARCHAR(30) NOT NULL DEFAULT 'single',
      tracking_date DATE NOT NULL DEFAULT CURRENT_DATE,
      started_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
      stopped_at TIMESTAMP WITH TIME ZONE,
      status VARCHAR(30) NOT NULL DEFAULT 'active',
      current_zone_status VARCHAR(30) NOT NULL DEFAULT 'inside',
      last_lat NUMERIC(10, 7),
      last_lng NUMERIC(10, 7),
      last_address TEXT,
      last_distance_m NUMERIC(10, 2) DEFAULT 0,
      last_ping_at TIMESTAMP WITH TIME ZONE,
      device_id VARCHAR(180),
      device_name VARCHAR(255),
      device_platform VARCHAR(120),
      device_changed BOOLEAN NOT NULL DEFAULT false,
      previous_device_id VARCHAR(180),
      previous_device_name VARCHAR(255),
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_wats_employee ON work_area_tracking_sessions(employee_id);
    CREATE INDEX IF NOT EXISTS idx_wats_status ON work_area_tracking_sessions(status);
    CREATE INDEX IF NOT EXISTS idx_wats_date ON work_area_tracking_sessions(tracking_date);

    CREATE TABLE IF NOT EXISTS work_area_exits (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      session_id UUID REFERENCES work_area_tracking_sessions(id) ON DELETE CASCADE,
      employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      company_id UUID,
      branch_id UUID,
      work_area_id UUID REFERENCES employee_work_areas(id) ON DELETE SET NULL,
      route_name VARCHAR(255),
      exit_date DATE NOT NULL DEFAULT CURRENT_DATE,
      exit_time TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
      return_time TIMESTAMP WITH TIME ZONE,
      duration_minutes INTEGER NOT NULL DEFAULT 0,
      exit_lat NUMERIC(10, 7),
      exit_lng NUMERIC(10, 7),
      exit_address TEXT,
      last_outside_lat NUMERIC(10, 7),
      last_outside_lng NUMERIC(10, 7),
      last_outside_address TEXT,
      max_distance_m NUMERIC(10, 2) DEFAULT 0,
      reason_category VARCHAR(120),
      reason_remarks TEXT,
      reason_submitted_at TIMESTAMP WITH TIME ZONE,
      is_pre_declared BOOLEAN NOT NULL DEFAULT false,
      device_changed BOOLEAN NOT NULL DEFAULT false,
      device_name VARCHAR(255),
      admin_status VARCHAR(30) NOT NULL DEFAULT 'pending',
      admin_remarks TEXT,
      reviewed_by UUID,
      reviewed_at TIMESTAMP WITH TIME ZONE,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_wae_employee ON work_area_exits(employee_id);
    CREATE INDEX IF NOT EXISTS idx_wae_session ON work_area_exits(session_id);
    CREATE INDEX IF NOT EXISTS idx_wae_date ON work_area_exits(exit_date);

    CREATE TABLE IF NOT EXISTS employee_location_logs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      session_id UUID REFERENCES work_area_tracking_sessions(id) ON DELETE CASCADE,
      exit_event_id UUID REFERENCES work_area_exits(id) ON DELETE SET NULL,
      employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      latitude NUMERIC(10, 7) NOT NULL,
      longitude NUMERIC(10, 7) NOT NULL,
      accuracy NUMERIC(10, 2),
      address TEXT,
      distance_from_area_m NUMERIC(10, 2),
      is_outside BOOLEAN NOT NULL DEFAULT false,
      device_id VARCHAR(180),
      recorded_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_ell_session ON employee_location_logs(session_id);
    CREATE INDEX IF NOT EXISTS idx_ell_exit ON employee_location_logs(exit_event_id);
    CREATE INDEX IF NOT EXISTS idx_ell_employee ON employee_location_logs(employee_id);

    CREATE TABLE IF NOT EXISTS work_area_device_alerts (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      session_id UUID REFERENCES work_area_tracking_sessions(id) ON DELETE SET NULL,
      company_id UUID,
      branch_id UUID,
      previous_device_id VARCHAR(180),
      previous_device_name VARCHAR(255),
      new_device_id VARCHAR(180),
      new_device_name VARCHAR(255),
      new_device_platform VARCHAR(120),
      new_user_agent TEXT,
      latitude NUMERIC(10, 7),
      longitude NUMERIC(10, 7),
      address TEXT,
      status VARCHAR(30) NOT NULL DEFAULT 'unreviewed',
      admin_remarks TEXT,
      reviewed_by UUID,
      reviewed_at TIMESTAMP WITH TIME ZONE,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_wada_employee ON work_area_device_alerts(employee_id);
    CREATE INDEX IF NOT EXISTS idx_wada_company ON work_area_device_alerts(company_id);
    CREATE INDEX IF NOT EXISTS idx_wada_branch ON work_area_device_alerts(branch_id);

    -- Ride Scheduling & Completion Tables
    CREATE TABLE IF NOT EXISTS employee_ride_schedules (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      company_id UUID,
      branch_id UUID,
      work_area_id UUID REFERENCES employee_work_areas(id) ON DELETE SET NULL,
      route_name VARCHAR(255) NOT NULL,
      schedule_date DATE NOT NULL DEFAULT CURRENT_DATE,
      target_rides INTEGER NOT NULL DEFAULT 1,
      allowed_start_time VARCHAR(10) NOT NULL DEFAULT '09:00',
      allowed_end_time VARCHAR(10) NOT NULL DEFAULT '18:00',
      max_minutes_per_ride INTEGER,
      notes TEXT,
      is_active BOOLEAN NOT NULL DEFAULT true,
      created_by UUID,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_ers_employee_date ON employee_ride_schedules(employee_id, schedule_date);
    CREATE INDEX IF NOT EXISTS idx_ers_date ON employee_ride_schedules(schedule_date);
    CREATE INDEX IF NOT EXISTS idx_ers_route ON employee_ride_schedules(route_name);

    CREATE TABLE IF NOT EXISTS employee_ride_logs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      schedule_id UUID NOT NULL REFERENCES employee_ride_schedules(id) ON DELETE CASCADE,
      session_id UUID REFERENCES work_area_tracking_sessions(id) ON DELETE SET NULL,
      employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      company_id UUID,
      branch_id UUID,
      work_area_id UUID REFERENCES employee_work_areas(id) ON DELETE SET NULL,
      route_name VARCHAR(255),
      ride_number INTEGER NOT NULL DEFAULT 1,
      ride_date DATE NOT NULL DEFAULT CURRENT_DATE,
      started_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
      completed_at TIMESTAMP WITH TIME ZONE,
      duration_minutes INTEGER NOT NULL DEFAULT 0,
      start_lat NUMERIC(10, 7),
      start_lng NUMERIC(10, 7),
      start_address TEXT,
      end_lat NUMERIC(10, 7),
      end_lng NUMERIC(10, 7),
      end_address TEXT,
      status VARCHAR(30) NOT NULL DEFAULT 'in_progress',
      is_on_time BOOLEAN NOT NULL DEFAULT true,
      was_outside_during_ride BOOLEAN NOT NULL DEFAULT false,
      remarks TEXT,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_erl_schedule ON employee_ride_logs(schedule_id);
    CREATE INDEX IF NOT EXISTS idx_erl_employee_date ON employee_ride_logs(employee_id, ride_date);
    CREATE INDEX IF NOT EXISTS idx_erl_status ON employee_ride_logs(status);

    -- Finger-drawn / Freehand Route Path Support on employee_work_areas
    ALTER TABLE employee_work_areas ADD COLUMN IF NOT EXISTS route_type VARCHAR(30) NOT NULL DEFAULT 'circle';
    ALTER TABLE employee_work_areas ADD COLUMN IF NOT EXISTS route_color VARCHAR(7);
    ALTER TABLE employee_work_areas ADD COLUMN IF NOT EXISTS path_points JSONB NOT NULL DEFAULT '[]'::jsonb;

    ALTER TABLE employee_work_areas ADD COLUMN IF NOT EXISTS coverage_mode VARCHAR(20) DEFAULT 'on_route';

    -- Street definitions survive assignment changes. Existing attendance, rides and
    -- rosters keep their employee_work_areas IDs.
    CREATE TABLE IF NOT EXISTS work_route_definitions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      company_id UUID NOT NULL REFERENCES companies(id),
      branch_id UUID REFERENCES branches(id),
      route_name VARCHAR(255) NOT NULL,
      route_color VARCHAR(7),
      description TEXT,
      latitude NUMERIC(10,7) NOT NULL,
      longitude NUMERIC(10,7) NOT NULL,
      radius_m INTEGER NOT NULL,
      route_type VARCHAR(30) NOT NULL,
      coverage_mode VARCHAR(20) NOT NULL,
      path_points JSONB NOT NULL,
      waypoints JSONB NOT NULL,
      created_by UUID NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE UNIQUE INDEX IF NOT EXISTS work_route_code_idx ON work_route_definitions
      (company_id, COALESCE(branch_id, '00000000-0000-0000-0000-000000000000'::uuid), upper(btrim(route_name)));
    ALTER TABLE employee_work_areas ADD COLUMN IF NOT EXISTS route_definition_id UUID
      REFERENCES work_route_definitions(id) ON DELETE SET NULL;
    CREATE INDEX IF NOT EXISTS work_area_definition_idx ON employee_work_areas (route_definition_id);

    -- Employee Mentioned Route Shortcuts / Alternate Paths
    CREATE TABLE IF NOT EXISTS work_area_shortcuts (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      company_id UUID,
      branch_id UUID,
      session_id UUID REFERENCES work_area_tracking_sessions(id) ON DELETE SET NULL,
      work_area_id UUID REFERENCES employee_work_areas(id) ON DELETE SET NULL,
      route_name VARCHAR(255),
      shortcut_date DATE NOT NULL DEFAULT CURRENT_DATE,
      shortcut_title VARCHAR(255) NOT NULL,
      shortcut_reason VARCHAR(120) NOT NULL DEFAULT 'Shorter / Faster Path',
      description TEXT,
      estimated_time_saved_min INTEGER DEFAULT 0,
      latitude NUMERIC(10, 7),
      longitude NUMERIC(10, 7),
      address TEXT,
      shortcut_path JSONB NOT NULL DEFAULT '[]'::jsonb,
      admin_status VARCHAR(30) NOT NULL DEFAULT 'pending',
      admin_remarks TEXT,
      reviewed_by UUID,
      reviewed_at TIMESTAMP WITH TIME ZONE,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_was_employee ON work_area_shortcuts(employee_id);
    CREATE INDEX IF NOT EXISTS idx_was_company ON work_area_shortcuts(company_id);
    CREATE INDEX IF NOT EXISTS idx_was_date ON work_area_shortcuts(shortcut_date);

    -- Dedicated Employee Field Tracking Login Credentials (Set by Tracker Admin)
    CREATE TABLE IF NOT EXISTS employee_tracker_credentials (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      employee_id UUID NOT NULL UNIQUE REFERENCES employees(id) ON DELETE CASCADE,
      company_id UUID,
      branch_id UUID,
      username VARCHAR(120) NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      is_active BOOLEAN NOT NULL DEFAULT true,
      last_login_at TIMESTAMP WITH TIME ZONE,
      created_by UUID,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_etc_company ON employee_tracker_credentials(company_id);
    CREATE INDEX IF NOT EXISTS idx_etc_username ON employee_tracker_credentials(LOWER(username));

    -- Field Employee OTP Login Tokens
    CREATE TABLE IF NOT EXISTS employee_tracker_otps (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      identifier VARCHAR(180) NOT NULL,
      otp_hash TEXT NOT NULL,
      expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      is_used BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_eto_employee ON employee_tracker_otps(employee_id);
    CREATE INDEX IF NOT EXISTS idx_eto_created ON employee_tracker_otps(created_at DESC);

    -- Delegated Tracker Portal Admin Access Grants (Branch Admin / Company Admin / Specific Employee)
    CREATE TABLE IF NOT EXISTS tracker_portal_access_grants (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      employee_id UUID REFERENCES employees(id) ON DELETE SET NULL,
      company_id UUID NOT NULL,
      scope_branch_id UUID,
      target_type VARCHAR(40) NOT NULL DEFAULT 'EMPLOYEE',
      is_active BOOLEAN NOT NULL DEFAULT true,
      granted_by UUID,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_tpag_company ON tracker_portal_access_grants(company_id);
    CREATE INDEX IF NOT EXISTS idx_tpag_user ON tracker_portal_access_grants(user_id);
  `);

  // Auto-seed dedicated 'Tracker Admin' role and default ready-to-use login account
  try {
    await db.query(
      `INSERT INTO roles (name, description)
       VALUES ('Tracker Admin', 'Dedicated Field Work Area & Ride Tracking Administrator')
       ON CONFLICT (name) DO NOTHING`
    );

    const roleRes = await db.query(
      `SELECT id FROM roles WHERE UPPER(REPLACE(name, ' ', '_')) = 'TRACKER_ADMIN' LIMIT 1`
    );
    if (roleRes.rows.length > 0) {
      const trackerRoleId = roleRes.rows[0].id;
      const existingTracker = await db.query(
        `SELECT id FROM users WHERE lower(email) = lower('tracker@technobuzz.com') AND deleted_at IS NULL LIMIT 1`
      );
      if (existingTracker.rows.length === 0) {
        const compRes = await db.query(
          `SELECT id FROM companies WHERE deleted_at IS NULL ORDER BY created_at ASC LIMIT 1`
        );
        const defaultCompanyId = compRes.rows[0]?.id || null;
        const pwdHash = await bcrypt.hash('Tracker@2026', 12);
        await db.query(
          `INSERT INTO users (role_id, email, password_hash, first_name, last_name, company_id, is_active)
           VALUES ($1, $2, $3, 'Tracker', 'Admin', $4, true)`,
          [trackerRoleId, 'tracker@technobuzz.com', pwdHash, defaultCompanyId]
        );
      }
    }
  } catch (seedErr) {
    console.warn('[WorkAreaTracking] Tracker Admin seed check warning:', seedErr.message);
  }

  // Ensure face attendance logs, check-in photo columns & single-device session columns
  await ensureFaceAndSessionSchema();

  // Performance indexes for 5,000+ concurrent tracked employees
  await db.query(`
    ALTER TABLE work_area_tracking_sessions ADD COLUMN IF NOT EXISTS face_punch_in_photo TEXT;
    ALTER TABLE work_area_tracking_sessions ADD COLUMN IF NOT EXISTS before_work_photo TEXT;
    ALTER TABLE work_area_tracking_sessions ADD COLUMN IF NOT EXISTS before_work_lat DOUBLE PRECISION;
    ALTER TABLE work_area_tracking_sessions ADD COLUMN IF NOT EXISTS before_work_lng DOUBLE PRECISION;
    ALTER TABLE work_area_tracking_sessions ADD COLUMN IF NOT EXISTS before_work_address TEXT;
    ALTER TABLE work_area_tracking_sessions ADD COLUMN IF NOT EXISTS before_work_at TIMESTAMPTZ;
    ALTER TABLE work_area_tracking_sessions ADD COLUMN IF NOT EXISTS after_work_at TIMESTAMPTZ;
    ALTER TABLE work_area_tracking_sessions ADD COLUMN IF NOT EXISTS after_work_photo TEXT;
    ALTER TABLE work_area_tracking_sessions ADD COLUMN IF NOT EXISTS after_work_lat DOUBLE PRECISION;
    ALTER TABLE work_area_tracking_sessions ADD COLUMN IF NOT EXISTS after_work_lng DOUBLE PRECISION;
    ALTER TABLE work_area_tracking_sessions ADD COLUMN IF NOT EXISTS after_work_address TEXT;
    CREATE INDEX IF NOT EXISTS idx_wat_sessions_status_emp ON work_area_tracking_sessions (status, employee_id);
    CREATE INDEX IF NOT EXISTS idx_emp_loc_logs_session_time ON employee_location_logs (session_id, recorded_at DESC);
    CREATE INDEX IF NOT EXISTS idx_emp_work_areas_emp_active ON employee_work_areas (employee_id, is_active);
    CREATE INDEX IF NOT EXISTS idx_employees_company_created_status ON employees (company_id, created_by, status) WHERE deleted_at IS NULL;
  `).catch(() => {});

  schemaEnsured = true;
}

function haversineDistanceMeters(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function getISTToday() {
  return moment().tz(TZ).format('YYYY-MM-DD');
}

function getISTDisplayTime() {
  return moment().tz(TZ).format('hh:mm A');
}

async function getEmployeeProfile(user) {
  let empId = user.employee_id;
  if (!empId) {
    const { rows } = await db.query(
      'SELECT id FROM employees WHERE user_id = $1 AND deleted_at IS NULL LIMIT 1',
      [user.id]
    );
    if (rows.length > 0) empId = rows[0].id;
  }
  if (!empId) {
    throw new AppError('Employee profile not linked to this user account.', 404);
  }
  const { rows } = await db.query(
    `SELECT e.id, e.employee_code, e.first_name, e.last_name, e.company_id, e.branch_id,
            b.branch_name, c.name AS company_name, d.name AS department_name
     FROM employees e
     LEFT JOIN branches b ON e.branch_id = b.id
     LEFT JOIN companies c ON e.company_id = c.id
     LEFT JOIN departments d ON e.department_id = d.id
     WHERE e.id = $1 AND e.deleted_at IS NULL`,
    [empId]
  );
  if (rows.length === 0) {
    throw new AppError('Employee record not found.', 404);
  }
  const emp = rows[0];
  emp.full_name = `${emp.first_name || ''} ${emp.last_name || ''}`.trim() || emp.employee_code;
  return emp;
}

function parseWaypoints(raw) {
  if (!raw) return [];
  const arr = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!Array.isArray(arr)) return [];
  return arr
    .map((wp) => ({
      name: String(wp.name || 'Checkpoint').trim(),
      latitude: Number(wp.latitude),
      longitude: Number(wp.longitude),
      radius_m: Math.max(20, Number(wp.radius_m || wp.radiusM || 200))
    }))
    .filter((wp) => Number.isFinite(wp.latitude) && Number.isFinite(wp.longitude));
}

function routeColor(value) {
  if (value == null || value === '') return null;
  if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value)) {
    throw new AppError('Choose a valid route color.', 400);
  }
  return value.toLowerCase();
}

// A street starts at the first point or at a pen lift. Never silently drop
// a bad vertex on write, which could create a new segment across a block.
function validateRoutePath(raw) {
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw); } catch { throw new AppError('Invalid street coordinates.', 400); }
  }
  const points = parsePathPoints(raw);
  if (!Array.isArray(raw) || points.length !== raw.length ||
      points.some(p => Math.abs(p.lat) > 90 || Math.abs(p.lng) > 180)) {
    throw new AppError('Invalid street coordinates.', 400);
  }
  let start = 0;
  let moved = false;
  for (let i = 0; i <= points.length; i++) {
    if (i === points.length || points[i].breakBefore) {
      if (!moved) throw new AppError('Draw at least two different points on each street.', 400);
      start = i;
      moved = false;
    } else if (points[i].lat !== points[start].lat || points[i].lng !== points[start].lng) {
      moved = true;
    }
  }
  return points;
}

function parsePathPoints(raw) {
  if (!raw) return [];
  let arr = raw;
  if (typeof raw === 'string') {
    try { arr = JSON.parse(raw); } catch { return []; }
  }
  if (!Array.isArray(arr)) return [];
  const coordinate = value => typeof value === 'number' ||
    (typeof value === 'string' && value.trim()) ? Number(value) : NaN;
  return arr
    .map((pt) => {
      if (Array.isArray(pt) && pt.length >= 2) {
        return { lat: coordinate(pt[0]), lng: coordinate(pt[1]) };
      }
      return {
        lat: coordinate(pt?.lat ?? pt?.latitude),
        lng: coordinate(pt?.lng ?? pt?.longitude),
        ...(pt?.breakBefore === true ? { breakBefore: true } : {})
      };
    })
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
}

/**
 * Shortest distance in meters from point (lat, lng) to line segment (lat1, lng1)-(lat2, lng2).
 * Uses equirectangular local-meter projection around the segment midpoint (accurate within <0.2% over city routes).
 */
function pointToSegmentDistanceMeters(lat, lng, lat1, lng1, lat2, lng2) {
  const cosLat = Math.cos((((lat1 + lat2) / 2) * Math.PI) / 180);
  const mPerDegLat = 111320;
  const mPerDegLng = 111320 * cosLat;

  const px = (lng - lng1) * mPerDegLng;
  const py = (lat - lat1) * mPerDegLat;
  const dx = (lng2 - lng1) * mPerDegLng;
  const dy = (lat2 - lat1) * mPerDegLat;
  const lenSq = dx * dx + dy * dy;

  if (lenSq === 0) {
    return Math.hypot(px, py);
  }
  const t = Math.max(0, Math.min(1, (px * dx + py * dy) / lenSq));
  const projX = t * dx;
  const projY = t * dy;
  return Math.hypot(px - projX, py - projY);
}

/**
 * Evaluates a GPS coordinate against one or multiple assigned routes (circle zones, waypoints,
 * and manually finger-drawn route path corridors).
 * Returns whether the employee is OUTSIDE all allowed route zones, plus closest route & distance.
 */
function normalizeCoverageMode(val, routeType) {
  const raw = String(val || '').trim().toLowerCase();
  if (raw === 'inside_route' || raw === 'inside') {
    return routeType === 'path' ? 'on_route' : 'inside_route';
  }
  return 'on_route';
}

/**
 * For every circle route with coverage_mode = 'inside_route', automatically finds ALL
 * active routes (sub-routes) contained within that circle's radius.
 * For 'on_route' routes, ONLY the exact route / drawn path is included.
 */
async function expandRoutesWithInsideSubRoutes(assignedRoutes, companyId) {
  if (!Array.isArray(assignedRoutes) || assignedRoutes.length === 0) return [];
  const hasInsideCircle = assignedRoutes.some(
    (r) => String(r.coverage_mode || 'on_route') === 'inside_route' && r.route_type !== 'path'
  );
  if (!hasInsideCircle) {
    return assignedRoutes.map((r) => ({ ...r, coverage_mode: r.coverage_mode || 'on_route', included_sub_routes: [] }));
  }

  const allRes = await db.query(
    `SELECT id, employee_id, route_name, description, latitude, longitude, radius_m, route_type, route_color, path_points, waypoints, coverage_mode
     FROM employee_work_areas
     WHERE is_active = true
       AND ($1::uuid IS NULL OR company_id = $1::uuid)`,
    [companyId || null]
  );
  const pool = allRes.rows;

  const expanded = [];
  const seenIds = new Set();

  for (const r of assignedRoutes) {
    const mode = normalizeCoverageMode(r.coverage_mode, r.route_type);
    const parentLat = Number(r.latitude);
    const parentLng = Number(r.longitude);
    const parentRad = Math.max(20, Number(r.radius_m) || 250);
    const includedSubs = [];

    if (mode === 'inside_route' && r.route_type !== 'path' && Number.isFinite(parentLat) && Number.isFinite(parentLng)) {
      for (const cand of pool) {
        if (String(cand.id) === String(r.id)) continue;
        const cLat = Number(cand.latitude);
        const cLng = Number(cand.longitude);
        const cPts = parsePathPoints(cand.path_points);
        let isInsideCircle = false;
        if (Number.isFinite(cLat) && Number.isFinite(cLng)) {
          if (haversineDistanceMeters(parentLat, parentLng, cLat, cLng) <= parentRad) {
            isInsideCircle = true;
          }
        }
        if (!isInsideCircle && cPts.length > 0) {
          isInsideCircle = cPts.some((pt) => haversineDistanceMeters(parentLat, parentLng, pt.lat, pt.lng) <= parentRad);
        }
        if (isInsideCircle) {
          includedSubs.push({
            ...cand,
            latitude: Number(cand.latitude),
            longitude: Number(cand.longitude),
            radius_m: Number(cand.radius_m || 250),
            path_points: cPts,
            waypoints: parseWaypoints(cand.waypoints),
            is_included_sub_route: true,
            parent_route_id: r.id,
            parent_route_name: r.route_name
          });
        }
      }
    }

    if (!seenIds.has(String(r.id))) {
      seenIds.add(String(r.id));
      expanded.push({ ...r, coverage_mode: mode, included_sub_routes: includedSubs });
    }
    for (const sub of includedSubs) {
      if (!seenIds.has(String(sub.id))) {
        seenIds.add(String(sub.id));
        expanded.push(sub);
      }
    }
  }
  return expanded;
}

function evaluateRoutesForPoint(routes, lat, lng) {
  if (!routes || routes.length === 0) {
    return {
      isOutside: false,
      distanceM: 0,
      allowedRadiusM: 0,
      matchedRoute: null,
      nearestRoute: null
    };
  }

  let bestInside = null;
  let nearestOverall = null;
  let minOverallDist = Infinity;
  let minAllowedRadius = 250;

  for (const route of routes) {
    const corridorM = Math.max(20, Number(route.radius_m) || 250);
    const pathPoints = parsePathPoints(route.path_points);

    // 1) If this is a finger-drawn path route, evaluate shortest distance to every drawn segment
    if (route.route_type === 'path' && pathPoints.length >= 2) {
      let minPathDist = Infinity;
      for (let i = 0; i < pathPoints.length - 1; i++) {
        if (pathPoints[i + 1].breakBefore) continue;
        const d = pointToSegmentDistanceMeters(
          lat, lng,
          pathPoints[i].lat, pathPoints[i].lng,
          pathPoints[i + 1].lat, pathPoints[i + 1].lng
        );
        if (d < minPathDist) minPathDist = d;
      }

      if (minPathDist < minOverallDist) {
        minOverallDist = minPathDist;
        nearestOverall = route;
        minAllowedRadius = corridorM;
      }
      if (minPathDist <= corridorM) {
        if (!bestInside || minPathDist < bestInside.dist) {
          bestInside = { route, dist: minPathDist, radiusM: corridorM, checkpointName: route.route_name };
        }
      }
    }

    // 2) Evaluate main circle center + any additional stop waypoints
    const checkpoints = [
      ...(route.route_type === 'path' && pathPoints.length >= 2
        ? []
        : [{
            name: route.route_name,
            latitude: Number(route.latitude),
            longitude: Number(route.longitude),
            radius_m: corridorM
          }]),
      ...parseWaypoints(route.waypoints)
    ];

    for (const cp of checkpoints) {
      if (!Number.isFinite(cp.latitude) || !Number.isFinite(cp.longitude)) continue;
      const dist = haversineDistanceMeters(lat, lng, cp.latitude, cp.longitude);
      if (dist < minOverallDist) {
        minOverallDist = dist;
        nearestOverall = route;
        minAllowedRadius = cp.radius_m;
      }
      if (dist <= cp.radius_m) {
        if (!bestInside || dist < bestInside.dist) {
          bestInside = { route, dist, radiusM: cp.radius_m, checkpointName: cp.name };
        }
      }
    }
  }

  if (bestInside) {
    return {
      isOutside: false,
      distanceM: Number(bestInside.dist.toFixed(1)),
      allowedRadiusM: bestInside.radiusM,
      matchedRoute: bestInside.route,
      nearestRoute: bestInside.route,
      checkpointName: bestInside.checkpointName
    };
  }

  return {
    isOutside: true,
    distanceM: Number((Number.isFinite(minOverallDist) ? minOverallDist : 0).toFixed(1)),
    allowedRadiusM: minAllowedRadius,
    matchedRoute: null,
    nearestRoute: nearestOverall,
    checkpointName: nearestOverall?.route_name || 'Assigned Work Area'
  };
}

/**
 * Notifies Branch Admins (same branch), Company Admins (same company), and Super Admins
 * both in the persistent `notifications` table and live via Socket.IO `work_area_alert`.
 */
async function notifyAdmins(io, emp, { alertType, title, message, relatedId, extraPayload = {} }) {
  try {
    const params = [];
    const roleConds = [];

    // Super Admins always get notified
    roleConds.push(`UPPER(REPLACE(r.name, ' ', '_')) IN ('SUPER_ADMIN', 'ADMIN')`);

    // Tracker Admins ONLY of this employee's assigned company (and matching branch if branch-scoped)
    if (emp.company_id && emp.branch_id) {
      params.push(emp.company_id);
      const cIdx = params.length;
      params.push(emp.branch_id);
      const bIdx = params.length;
      roleConds.push(
        `(UPPER(REPLACE(r.name, ' ', '_')) IN ('TRACKER_ADMIN', 'TRACKING_ADMIN') AND u.company_id = $${cIdx} AND (u.branch_id IS NULL OR u.branch_id = $${bIdx}))`
      );
    } else if (emp.company_id) {
      params.push(emp.company_id);
      roleConds.push(
        `(UPPER(REPLACE(r.name, ' ', '_')) IN ('TRACKER_ADMIN', 'TRACKING_ADMIN') AND u.company_id = $${params.length})`
      );
    }

    // Company Admins of this employee's company
    if (emp.company_id) {
      params.push(emp.company_id);
      roleConds.push(`(UPPER(REPLACE(r.name, ' ', '_')) = 'COMPANY_ADMIN' AND u.company_id = $${params.length})`);
    }

    // Branch Admins / HR of this employee's branch
    if (emp.branch_id) {
      params.push(emp.branch_id);
      roleConds.push(`(UPPER(REPLACE(r.name, ' ', '_')) IN ('BRANCH_ADMIN', 'HR') AND u.branch_id = $${params.length})`);
    } else if (emp.company_id) {
      params.push(emp.company_id);
      roleConds.push(`(UPPER(REPLACE(r.name, ' ', '_')) IN ('BRANCH_ADMIN', 'HR') AND u.company_id = $${params.length})`);
    }

    const { rows: adminUsers } = await db.query(
      `SELECT DISTINCT u.id, r.name AS role_name
       FROM users u
       JOIN roles r ON u.role_id = r.id
       WHERE u.deleted_at IS NULL
         AND u.is_active = true
         AND (${roleConds.join(' OR ')})`,
      params
    );

    if (adminUsers.length > 0) {
      const values = [];
      const placeholders = [];
      let idx = 1;
      for (const adm of adminUsers) {
        placeholders.push(`($${idx}, $${idx + 1}, $${idx + 2}, $${idx + 3}, $${idx + 4}, $${idx + 5}, $${idx + 6})`);
        values.push(
          adm.id,
          adm.role_name,
          title,
          message,
          'IN_APP',
          'WorkAreaTracking',
          relatedId || null
        );
        idx += 7;
      }

      await db.query(
        `INSERT INTO notifications (recipient_id, recipient_role, title, message, channel, related_module, related_module_id)
         VALUES ${placeholders.join(', ')}`,
        values
      );

      if (io) {
        const socketPayload = {
          alertType,
          title,
          message,
          employeeId: emp.id,
          employeeCode: emp.employee_code,
          employeeName: emp.full_name,
          branchName: emp.branch_name,
          relatedId,
          timestamp: new Date().toISOString(),
          ...extraPayload
        };

        for (const adm of adminUsers) {
          io.to(`user_${adm.id}`).emit('work_area_alert', socketPayload);
        }
      }
    }
  } catch (err) {
    console.error('[WorkAreaTracking] Failed to notify admins:', err.message);
  }
}

/**
 * Checks if the incoming device differs from the employee's registered primary device.
 * If first time, registers it. If different device, logs a device alert & notifies admins immediately!
 */
async function verifyOrRegisterDevice(io, emp, sessionId, deviceInfo, coords = {}) {
  const incomingId = String(deviceInfo.deviceId || '').trim();
  if (!incomingId) {
    return { deviceChanged: false, previousDevice: null, alertCreated: null };
  }

  const deviceName = String(deviceInfo.deviceName || 'Unknown Device').substring(0, 250);
  const devicePlatform = String(deviceInfo.devicePlatform || '').substring(0, 115);
  const userAgent = String(deviceInfo.userAgent || '');

  const { rows } = await db.query(
    'SELECT * FROM employee_registered_devices WHERE employee_id = $1 LIMIT 1',
    [emp.id]
  );

  if (rows.length === 0) {
    await db.query(
      `INSERT INTO employee_registered_devices (employee_id, device_id, device_name, device_platform, user_agent)
       VALUES ($1, $2, $3, $4, $5)`,
      [emp.id, incomingId, deviceName, devicePlatform, userAgent]
    );
    return { deviceChanged: false, previousDevice: null, alertCreated: null };
  }

  const registered = rows[0];
  if (registered.device_id === incomingId) {
    await db.query(
      `UPDATE employee_registered_devices
       SET last_seen_at = CURRENT_TIMESTAMP,
           device_name = COALESCE(NULLIF($2, ''), device_name)
       WHERE employee_id = $1`,
      [emp.id, deviceName]
    );
    return { deviceChanged: false, previousDevice: registered, alertCreated: null };
  }

  // DIFFERENT DEVICE DETECTED!
  // Check if we already logged an alert for this exact session + new_device_id
  let alertRow = null;
  const existingAlert = sessionId
    ? await db.query(
        `SELECT * FROM work_area_device_alerts
         WHERE session_id = $1 AND new_device_id = $2
         LIMIT 1`,
        [sessionId, incomingId]
      )
    : { rows: [] };

  if (existingAlert.rows.length === 0) {
    const ins = await db.query(
      `INSERT INTO work_area_device_alerts (
         employee_id, session_id, company_id, branch_id,
         previous_device_id, previous_device_name,
         new_device_id, new_device_name, new_device_platform, new_user_agent,
         latitude, longitude, address
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING *`,
      [
        emp.id, sessionId || null, emp.company_id, emp.branch_id,
        registered.device_id, registered.device_name || 'Registered Device',
        incomingId, deviceName, devicePlatform, userAgent,
        coords.latitude || null, coords.longitude || null, coords.address || null
      ]
    );
    alertRow = ins.rows[0];

    const locPart = coords.address ? ` at ${coords.address}` : '';
    await notifyAdmins(io, emp, {
      alertType: 'DEVICE_CHANGE',
      title: `⚠️ Device Change Alert: ${emp.full_name} (${emp.employee_code})`,
      message: `${emp.full_name} (${emp.employee_code}) started Work Area Tracking from a DIFFERENT device! Registered: "${registered.device_name || 'Primary Phone'}" → New: "${deviceName}"${locPart} (${getISTDisplayTime()} IST).`,
      relatedId: alertRow.id,
      extraPayload: {
        previousDeviceName: registered.device_name,
        newDeviceName: deviceName,
        latitude: coords.latitude,
        longitude: coords.longitude,
        address: coords.address
      }
    });
  } else {
    alertRow = existingAlert.rows[0];
  }

  return {
    deviceChanged: true,
    previousDevice: registered,
    alertCreated: alertRow
  };
}

// ============================================================================
// ADMIN: ROUTE / WORK AREA ASSIGNMENT (MULTIPLE ROUTES PER EMPLOYEE)
// ============================================================================

exports.listRoutes = async (user, query = {}) => {
  await ensureWorkAreaTrackingSchema();
  const values = [];
  const conds = buildTenantFilter(user, 'e', values);

  conds.push('w.is_active = true');
  if (query.employeeId) {
    values.push(query.employeeId);
    conds.push(`w.employee_id = $${values.length}`);
  }

  const { rows } = await db.query(
    `SELECT w.*,
            e.created_by AS supervisor_id,
            e.employee_code, e.first_name, e.last_name,
            TRIM(COALESCE(e.first_name, '') || ' ' || COALESCE(e.last_name, '')) AS employee_name,
            d.name AS department_name,
            b.branch_name,
            rd.device_id AS registered_device_id,
            rd.device_name AS registered_device_name,
            rd.last_seen_at AS device_last_seen_at
     FROM employee_work_areas w
     JOIN employees e ON w.employee_id = e.id
     LEFT JOIN departments d ON e.department_id = d.id
     LEFT JOIN branches b ON e.branch_id = b.id
     LEFT JOIN employee_registered_devices rd ON rd.employee_id = e.id
     WHERE ${conds.join(' AND ')}
     ORDER BY e.employee_code ASC, w.created_at DESC`,
    values
  );

  // Enrich any inside_route circle routes with automatically discovered sub-routes inside them
  const allActiveByComp = new Map();
  if (rows.some((r) => String(r.coverage_mode || 'on_route') === 'inside_route' && r.route_type !== 'path')) {
    const subRes = await db.query(
      `SELECT id, company_id, route_name, latitude, longitude, radius_m, route_type, route_color, path_points
       FROM employee_work_areas WHERE is_active = true`
    );
    for (const sr of subRes.rows) {
      const k = String(sr.company_id || '');
      if (!allActiveByComp.has(k)) allActiveByComp.set(k, []);
      allActiveByComp.get(k).push(sr);
    }
  }
  const enriched = rows.map((r) => {
    const mode = normalizeCoverageMode(r.coverage_mode, r.route_type);
    const subs = [];
    if (mode === 'inside_route' && r.route_type !== 'path') {
      const pLat = Number(r.latitude), pLng = Number(r.longitude), pRad = Math.max(20, Number(r.radius_m) || 250);
      const pool = allActiveByComp.get(String(r.company_id || '')) || [];
      for (const c of pool) {
        if (String(c.id) === String(r.id)) continue;
        const cLat = Number(c.latitude), cLng = Number(c.longitude);
        const cPts = parsePathPoints(c.path_points);
        const hit = (Number.isFinite(cLat) && Number.isFinite(cLng) && haversineDistanceMeters(pLat, pLng, cLat, cLng) <= pRad) ||
          cPts.some((pt) => haversineDistanceMeters(pLat, pLng, pt.lat, pt.lng) <= pRad);
        if (hit) {
          subs.push({ id: c.id, route_name: c.route_name, route_type: c.route_type, radius_m: Number(c.radius_m || 250) });
        }
      }
    }
    return { ...r, coverage_mode: mode, included_sub_routes: subs, included_sub_routes_count: subs.length };
  });

  return enriched;
};

function validateRouteItem(item, defaultCoverage, label = '') {
  const routeName = item.routeName ?? item.route_name;
  if (!routeName || !String(routeName).trim()) {
    throw new AppError(`${label}Route / Work Area Name is required.`, 400);
  }
  if (String(routeName).trim().length > 255) throw new AppError('Route code is too long.', 400);
  const rawPath = item.pathPoints ?? item.path_points ?? [];
  const requestedType = item.routeType ?? item.route_type;
  const routeType = requestedType === 'path' || (!requestedType && rawPath.length) ? 'path' : 'circle';
  const pathPoints = routeType === 'path' ? validateRoutePath(rawPath) : [];

  let lat = item.latitude == null ? NaN : Number(item.latitude);
  let lng = item.longitude == null ? NaN : Number(item.longitude);
  if ((!Number.isFinite(lat) || !Number.isFinite(lng)) && pathPoints.length > 0) {
    const mid = pathPoints[Math.floor(pathPoints.length / 2)];
    lat = mid.lat;
    lng = mid.lng;
  }

  const rad = Math.max(20, Number(item.radiusM ?? item.radius_m ?? (routeType === 'path' ? 150 : 250)));
  if (!Number.isFinite(rad) || !Number.isInteger(rad)) throw new AppError('Enter a radius in whole meters.', 400);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    throw new AppError(`${label}Valid Latitude and Longitude coordinates (or a drawn route path) are required.`, 400);
  }
  return {
    routeName: String(routeName).trim(),
    routeColor: routeColor(item.routeColor ?? item.route_color),
    description: item.description ? String(item.description).trim() : null,
    lat,
    lng,
    rad,
    routeType,
    coverageMode: normalizeCoverageMode(item.coverageMode ?? item.coverage_mode ?? defaultCoverage, routeType),
    pathPoints,
    waypoints: parseWaypoints(item.waypoints || [])
  };
}

exports.routeCatalog = require('./routeCatalog')({
  ensureWorkAreaTrackingSchema, buildTenantFilter, validateRouteItem,
  listRoutes: exports.listRoutes
});

exports.createRoute = async (user, data) => {
  await ensureWorkAreaTrackingSchema();
  const role = normalizeRole(user.role);
  const { employeeId } = data;

  if (!employeeId) {
    throw new AppError('Employee is required.', 400);
  }

  const empRes = await db.query(
    'SELECT id, company_id, branch_id, employee_code, first_name, last_name FROM employees WHERE id = $1 AND deleted_at IS NULL',
    [employeeId]
  );
  if (empRes.rows.length === 0) {
    throw new AppError('Employee not found.', 404);
  }
  const emp = empRes.rows[0];

  const assignedCompId = user.has_tracker_admin_access
    ? (user.tracker_company_id || user.assigned_company_id || user.company_id)
    : (user.assigned_company_id || user.company_id);
  const assignedBranchId = user.has_tracker_admin_access
    ? (user.tracker_branch_id || null)
    : (user.assigned_branch_id || null);

  if (isTrackerAdmin(role) || user.has_tracker_admin_access) {
    if (!assignedCompId || emp.company_id !== assignedCompId) {
      throw new AppError('You can only assign routes to employees in your assigned company.', 403);
    }
    if (assignedBranchId && emp.branch_id !== assignedBranchId) {
      throw new AppError('You can only assign routes to employees in your assigned branch.', 403);
    }
  } else if (isBranchAdmin(role) && user.branch_id && emp.branch_id !== user.branch_id) {
    throw new AppError('You can only assign routes to employees in your branch.', 403);
  } else if (isCompanyAdmin(role) && user.company_id && emp.company_id !== user.company_id) {
    throw new AppError('You can only assign routes to employees in your company.', 403);
  }

  // Support both bulk (`routes: [...]`) and single-route payloads
  const rawItems = Array.isArray(data.routes) && data.routes.length > 0
    ? data.routes
    : [data];

  const validatedItems = rawItems.map((item, idx) => validateRouteItem(item,
    data.coverageMode ?? data.coverage_mode, rawItems.length > 1 ? `Route #${idx + 1}: ` : ''));

  const created = [];
  for (const item of validatedItems) {
    const { rows } = await db.query(
      `INSERT INTO employee_work_areas (
         employee_id, company_id, branch_id, route_name, description,
         latitude, longitude, radius_m, route_type, coverage_mode, path_points, waypoints, is_active, created_by, route_color
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12::jsonb, true, $13, $14)
       RETURNING *`,
      [
        emp.id, emp.company_id, emp.branch_id,
        item.routeName, item.description,
        item.lat, item.lng, item.rad,
        item.routeType, item.coverageMode, JSON.stringify(item.pathPoints),
        JSON.stringify(item.waypoints), user.id, item.routeColor
      ]
    );
    created.push(rows[0]);
  }

  return Array.isArray(data.routes) ? { routes: created, count: created.length } : created[0];
};

exports.updateRoute = async (user, routeId, data) => {
  await ensureWorkAreaTrackingSchema();
  const values = [routeId];
  const scope = buildTenantFilter(user, 'e', values);
  const existing = await db.query(
    `SELECT w.* FROM employee_work_areas w JOIN employees e ON e.id = w.employee_id
     WHERE w.id = $1 AND ${scope.join(' AND ')}`, values);
  if (existing.rows.length === 0) {
    throw new AppError('Assigned route not found.', 404);
  }
  const cur = existing.rows[0];
  if (cur.route_definition_id) throw new AppError('Edit this shared route in Assign Routes.', 409);

  const routeName = data.routeName !== undefined ? String(data.routeName).trim() : cur.route_name;
  const description = data.description !== undefined ? data.description : cur.description;
  if (!routeName) throw new AppError('Enter a route name.', 400);
  const color = routeColor(data.routeColor ?? data.route_color ?? cur.route_color);
  const routeType = (data.routeType ?? data.route_type ?? cur.route_type) === 'path' ? 'path' : 'circle';
  const pathPoints = routeType === 'path' ? validateRoutePath(data.pathPoints ?? data.path_points ?? cur.path_points) : [];

  const lat = data.latitude !== undefined ? Number(data.latitude) : Number(cur.latitude);
  const lng = data.longitude !== undefined ? Number(data.longitude) : Number(cur.longitude);
  const rad = data.radiusM !== undefined || data.radius_m !== undefined
    ? Math.max(20, Number(data.radiusM ?? data.radius_m))
    : cur.radius_m;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || !Number.isInteger(rad)) {
    throw new AppError('Enter valid coordinates and a radius in whole meters.', 400);
  }
  const isActive = data.isActive !== undefined ? Boolean(data.isActive) : (data.is_active !== undefined ? Boolean(data.is_active) : cur.is_active);
  const waypoints = data.waypoints !== undefined ? parseWaypoints(data.waypoints) : parseWaypoints(cur.waypoints);
  const coverageMode = normalizeCoverageMode(
    data.coverageMode ?? data.coverage_mode ?? cur.coverage_mode,
    routeType
  );

  const { rows } = await db.query(
    `UPDATE employee_work_areas
     SET route_name = $1, description = $2, latitude = $3, longitude = $4,
         radius_m = $5, route_type = $6, coverage_mode = $7, path_points = $8::jsonb, waypoints = $9::jsonb,
         is_active = $10, route_color = $12, updated_at = CURRENT_TIMESTAMP
     WHERE id = $11
     RETURNING *`,
    [routeName, description, lat, lng, rad, routeType, coverageMode, JSON.stringify(pathPoints), JSON.stringify(waypoints), isActive, routeId, color]
  );
  return rows[0];
};

exports.deleteRoute = async (user, routeId) => {
  await ensureWorkAreaTrackingSchema();
  const values = [routeId];
  const scope = buildTenantFilter(user, 'e', values);
  const { rowCount } = await db.query(
    `DELETE FROM employee_work_areas w USING employees e
     WHERE w.id = $1 AND w.route_definition_id IS NULL AND w.employee_id = e.id AND ${scope.join(' AND ')}`, values);
  if (rowCount === 0) {
    throw new AppError('Route not found.', 404);
  }
  return { id: routeId };
};

// ============================================================================
// ESS: EMPLOYEE START / PING / REASON / STOP TRACKING
// ============================================================================

exports.getMyTrackingStatus = async (user) => {
  await ensureWorkAreaTrackingSchema();
  const emp = await getEmployeeProfile(user);
  const today = getISTToday();

  const [routesRes, sessionRes, deviceRes, exitsRes, rideSchedRes, rideLogsRes, attRes, shortcutsRes] = await Promise.all([
    db.query(
      `SELECT * FROM employee_work_areas
       WHERE employee_id = $1 AND is_active = true
       ORDER BY created_at ASC`,
      [emp.id]
    ),
    db.query(
      `SELECT s.*, w.route_name, w.latitude AS route_lat, w.longitude AS route_lng, w.radius_m AS route_radius_m,
              w.route_type, w.route_color, w.path_points
       FROM work_area_tracking_sessions s
       LEFT JOIN employee_work_areas w ON s.work_area_id = w.id
       WHERE s.employee_id = $1 AND s.status = 'active'
       ORDER BY s.started_at DESC
       LIMIT 1`,
      [emp.id]
    ),
    db.query(
      'SELECT device_id, device_name, device_platform, first_registered_at, last_seen_at FROM employee_registered_devices WHERE employee_id = $1 LIMIT 1',
      [emp.id]
    ),
    db.query(
      `SELECT * FROM work_area_exits
       WHERE employee_id = $1 AND exit_date = $2
       ORDER BY created_at DESC`,
      [emp.id, today]
    ),
    db.query(
      `SELECT * FROM employee_ride_schedules
       WHERE employee_id = $1 AND schedule_date = $2 AND is_active = true
       ORDER BY allowed_start_time ASC, created_at ASC`,
      [emp.id, today]
    ),
    db.query(
      `SELECT * FROM employee_ride_logs
       WHERE employee_id = $1 AND ride_date = $2
       ORDER BY ride_number ASC, started_at ASC`,
      [emp.id, today]
    ),
    db.query(
      `SELECT id, date, status, check_in, check_out, work_hours, overtime_hours
       FROM attendance
       WHERE employee_id = $1 AND date = $2
       LIMIT 1`,
      [emp.id, today]
    ),
    db.query(
      `SELECT * FROM work_area_shortcuts
       WHERE employee_id = $1
       ORDER BY created_at DESC
       LIMIT 25`,
      [emp.id]
    )
  ]);

  const activeSession = sessionRes.rows[0] || null;
  let openExit = null;
  let recentLogs = [];

  if (activeSession) {
    const [openExitRes, logsRes] = await Promise.all([
      db.query(
        `SELECT * FROM work_area_exits
         WHERE session_id = $1 AND return_time IS NULL
         ORDER BY exit_time DESC LIMIT 1`,
        [activeSession.id]
      ),
      db.query(
        `SELECT * FROM employee_location_logs
         WHERE session_id = $1
         ORDER BY recorded_at DESC LIMIT 20`,
        [activeSession.id]
      )
    ]);
    openExit = openExitRes.rows[0] || null;
    recentLogs = logsRes.rows;
  }

  const logsBySchedule = new Map();
  for (const rl of rideLogsRes.rows) {
    const k = String(rl.schedule_id);
    if (!logsBySchedule.has(k)) logsBySchedule.set(k, []);
    logsBySchedule.get(k).push(rl);
  }

  const todayRideSchedules = rideSchedRes.rows.map((sc) => {
    const logs = logsBySchedule.get(String(sc.id)) || [];
    const completedLogs = logs.filter((l) => l.status === 'completed');
    const activeRide = logs.find((l) => l.status === 'in_progress') || null;
    const totalRouteMinutes = completedLogs.reduce((acc, l) => acc + (Number(l.duration_minutes) || 0), 0);
    return {
      ...sc,
      completed_rides: completedLogs.length,
      remaining_rides: Math.max(0, Number(sc.target_rides) - completedLogs.length),
      all_completed: completedLogs.length >= Number(sc.target_rides),
      active_ride: activeRide,
      total_route_minutes: totalRouteMinutes,
      ride_logs: logs
    };
  });

  const attRec = attRes.rows[0] || null;

  // Include live face registration status so frontend immediately warns unregistered employees
  const faceDescRes = await db.query(
    `SELECT EXISTS(SELECT 1 FROM face_enrollment_requests f WHERE f.employee_id=e.id AND f.status='approved'
                     AND COALESCE(f.captures->0->>'photoData', f.captures->0->>'photoDataUrl', f.captures->0->>'photo') IS NOT NULL) AS has_desc,
            (SELECT f.status FROM face_enrollment_requests f WHERE f.employee_id = e.id ORDER BY f.created_at DESC LIMIT 1) AS req_status,
            (SELECT f.review_reason FROM face_enrollment_requests f WHERE f.employee_id = e.id ORDER BY f.created_at DESC LIMIT 1) AS review_reason
     FROM employees e WHERE e.id = $1 LIMIT 1`,
    [emp.id]
  );
  const fRow = faceDescRes.rows[0] || {};

  return {
    employee: {
      id: emp.id,
      employeeCode: emp.employee_code,
      fullName: emp.full_name,
      companyName: emp.company_name,
      branchName: emp.branch_name,
      departmentName: emp.department_name,
      hasRegisteredFace: Boolean(fRow.has_desc),
      faceRequestStatus: fRow.req_status || null,
      faceReviewReason: fRow.review_reason || null
    },
    faceStatus: {
      hasRegisteredFace: Boolean(fRow.has_desc),
      requestStatus: fRow.req_status || null,
      reviewReason: fRow.review_reason || null
    },
    attendance: {
      hasPunchedIn: !!attRec,
      hasPunchedOut: !!(attRec && attRec.check_out),
      checkIn: attRec?.check_in || null,
      checkOut: attRec?.check_out || null,
      status: attRec?.status || null,
      workHours: attRec?.work_hours || null
    },
    assignedRoutes: routesRes.rows.map((r) => ({
      ...r,
      path_points: parsePathPoints(r.path_points),
      waypoints: parseWaypoints(r.waypoints)
    })),
    registeredDevice: deviceRes.rows[0] || null,
    activeSession,
    openExit,
    todayExits: exitsRes.rows,
    recentLogs,
    todayRideSchedules,
    myShortcuts: shortcutsRes.rows
  };
};

exports.startTracking = async (user, data, io) => {
  await ensureWorkAreaTrackingSchema();
  const emp = await getEmployeeProfile(user);
  const today = getISTToday();

  const { workAreaId, latitude, longitude, accuracy, address, deviceId, deviceName, devicePlatform, userAgent } = data;

  // Hard production gate: Admin must approve employee, phone, and face enrollment!
  const empApprRes = await db.query(`SELECT approval_status, approval_note FROM employees WHERE id = $1 LIMIT 1`, [emp.id]);
  if (empApprRes.rows[0] && empApprRes.rows[0].approval_status !== 'approved') {
    throw new AppError(
      `Your employee account is "${empApprRes.rows[0].approval_status}". Admin approval is required before starting tracking.`,
      403
    );
  }
  const devGateRes = await db.query(
    `SELECT approval_status, revocation_reason FROM employee_registered_devices WHERE employee_id = $1 LIMIT 1`,
    [emp.id]
  );
  if (devGateRes.rows[0]) {
    const st = devGateRes.rows[0].approval_status;
    if (st === 'revoked') {
      throw new AppError(`Your phone link was revoked (${devGateRes.rows[0].revocation_reason || 'reported lost/replaced'}). Register a new phone or request a review.`, 403);
    }
    if (st === 'pending') {
      throw new AppError('Your phone is pending admin approval. You cannot start tracking until your device link is approved.', 403);
    }
  }
  const faceGateRes = await db.query(
    `SELECT status, review_reason FROM face_enrollment_requests WHERE employee_id = $1
     ORDER BY (status='approved') DESC, created_at DESC LIMIT 1`,
    [emp.id]
  );
  if (faceGateRes.rows[0] && faceGateRes.rows[0].status !== 'approved' && !data.fromSupervisorHandoff) {
    throw new AppError(`Face enrollment is "${faceGateRes.rows[0].status}"${faceGateRes.rows[0].review_reason ? ` (${faceGateRes.rows[0].review_reason})` : ''}. Pending requests cannot authorize a check-in.`, 403);
  }

  const lat = Number(latitude);
  const lng = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw new AppError('Live GPS coordinates (latitude & longitude) are required to start Work Area Tracking.', 400);
  }

  // Fetch employee's active assigned routes
  const { rows: allRoutes } = await db.query(
    'SELECT * FROM employee_work_areas WHERE employee_id = $1 AND is_active = true ORDER BY created_at ASC',
    [emp.id]
  );

  if (allRoutes.length === 0) {
    throw new AppError('No Work Area / Route has been assigned to you yet. Please ask your Admin to assign a Work Area first.', 400);
  }

  let routeMode = 'all';
  let selectedRouteId = null;
  let routesToEvaluate = allRoutes;

  if (workAreaId && workAreaId !== 'ALL') {
    const found = allRoutes.find((r) => String(r.id) === String(workAreaId));
    if (!found) {
      throw new AppError('Selected Work Area / Route is not assigned to you.', 400);
    }
    routeMode = 'single';
    selectedRouteId = found.id;
    routesToEvaluate = [found];
  } else if (allRoutes.length === 1) {
    routeMode = 'single';
    selectedRouteId = allRoutes[0].id;
  }

  // Close any previous open active sessions for this employee
  await db.query(
    `UPDATE work_area_tracking_sessions
     SET status = 'stopped', stopped_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
     WHERE employee_id = $1 AND status = 'active'`,
    [emp.id]
  );

  const expandedForStart = await expandRoutesWithInsideSubRoutes(routesToEvaluate, emp.company_id);
  const evalRes = evaluateRoutesForPoint(expandedForStart, lat, lng);
  const zoneStatus = evalRes.isOutside ? 'outside' : 'inside';

  // Create the active tracking session
  const { rows: sessRows } = await db.query(
    `INSERT INTO work_area_tracking_sessions (
       employee_id, user_id, company_id, branch_id, work_area_id, route_mode,
       tracking_date, status, current_zone_status,
       last_lat, last_lng, last_address, last_distance_m, last_ping_at,
       device_id, device_name, device_platform
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'active', $8, $9, $10, $11, $12, CURRENT_TIMESTAMP, $13, $14, $15)
     RETURNING *`,
    [
      emp.id, user.id, emp.company_id, emp.branch_id, selectedRouteId, routeMode,
      today, zoneStatus,
      lat, lng, address || `${lat.toFixed(5)}, ${lng.toFixed(5)}`, evalRes.distanceM,
      deviceId || null, deviceName || null, devicePlatform || null
    ]
  );
  let session = sessRows[0];

  // Check device binding & notify admins immediately if mobile/device changed!
  const deviceCheck = await verifyOrRegisterDevice(
    io,
    emp,
    session.id,
    { deviceId, deviceName, devicePlatform, userAgent },
    { latitude: lat, longitude: lng, address }
  );

  if (deviceCheck.deviceChanged) {
    const updSess = await db.query(
      `UPDATE work_area_tracking_sessions
       SET device_changed = true,
           previous_device_id = $1,
           previous_device_name = $2,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $3
       RETURNING *`,
      [deviceCheck.previousDevice?.device_id || null, deviceCheck.previousDevice?.device_name || null, session.id]
    );
    session = updSess.rows[0];
  }

  // If employee started tracking while ALREADY outside the assigned route/area
  let openExit = null;
  if (evalRes.isOutside) {
    const routeLabel = evalRes.nearestRoute?.route_name || 'Assigned Work Area';
    const exitIns = await db.query(
      `INSERT INTO work_area_exits (
         session_id, employee_id, company_id, branch_id, work_area_id, route_name,
         exit_date, exit_time, duration_minutes,
         exit_lat, exit_lng, exit_address,
         last_outside_lat, last_outside_lng, last_outside_address,
         max_distance_m, device_changed, device_name
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP, 0, $8, $9, $10, $8, $9, $10, $11, $12, $13)
       RETURNING *`,
      [
        session.id, emp.id, emp.company_id, emp.branch_id,
        evalRes.nearestRoute?.id || selectedRouteId, routeLabel,
        today, lat, lng, address || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
        evalRes.distanceM, deviceCheck.deviceChanged, deviceName || null
      ]
    );
    openExit = exitIns.rows[0];

    await notifyAdmins(io, emp, {
      alertType: 'OUT_OF_AREA',
      title: `🚨 Out of Work Area: ${emp.full_name} (${emp.employee_code})`,
      message: `${emp.full_name} (${emp.employee_code}) started tracking OUTSIDE "${routeLabel}" (${Math.round(evalRes.distanceM)}m away) at ${address || `${lat.toFixed(4)}, ${lng.toFixed(4)}`} (${getISTDisplayTime()} IST).`,
      relatedId: openExit.id,
      extraPayload: {
        routeName: routeLabel,
        distanceM: evalRes.distanceM,
        latitude: lat,
        longitude: lng,
        address
      }
    });
  }

  // Log initial GPS trail point
  await db.query(
    `INSERT INTO employee_location_logs (
       session_id, exit_event_id, employee_id, latitude, longitude, accuracy, address,
       distance_from_area_m, is_outside, device_id
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      session.id, openExit?.id || null, emp.id,
      lat, lng, accuracy || null, address || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
      evalRes.distanceM, evalRes.isOutside, deviceId || null
    ]
  );

  return {
    session,
    evaluation: evalRes,
    openExit,
    deviceChanged: deviceCheck.deviceChanged,
    deviceAlert: deviceCheck.alertCreated,
    promptReason: evalRes.isOutside && (!openExit || !openExit.reason_category)
  };
};

exports.recordPing = async (user, data, io) => {
  await ensureWorkAreaTrackingSchema();
  const emp = await getEmployeeProfile(user);
  const today = getISTToday();

  const { latitude, longitude, accuracy, address, deviceId, deviceName, devicePlatform, userAgent } = data;
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw new AppError('Valid GPS coordinates are required.', 400);
  }

  // Tracking MUST only run if employee has an active ESS-started session
  const { rows: sessRows } = await db.query(
    `SELECT * FROM work_area_tracking_sessions
     WHERE employee_id = $1 AND status = 'active'
     ORDER BY started_at DESC LIMIT 1`,
    [emp.id]
  );
  if (sessRows.length === 0) {
    return {
      trackingActive: false,
      stopped: true,
      message: 'Tracking is not started. Please start Work Area Tracking from ESS.'
    };
  }
  let session = sessRows[0];

  // Safety guard: if Admin/Supervisor manually checked out today's attendance, stop tracking & pings immediately!
  const attOutCheck = await db.query(
    `SELECT check_out FROM attendance WHERE employee_id = $1 AND date = $2::date LIMIT 1`,
    [emp.id, today]
  );
  if (attOutCheck.rows[0]?.check_out) {
    await db.query(
      `UPDATE work_area_tracking_sessions SET status = 'stopped', stopped_at = COALESCE(stopped_at, NOW()), updated_at = NOW()
       WHERE employee_id = $1 AND status = 'active'`,
      [emp.id]
    ).catch(() => {});
    return {
      trackingActive: false,
      stopped: true,
      message: 'Attendance already checked out — live tracking stopped.'
    };
  }

  // Check if device switched mid-session
  const deviceCheck = await verifyOrRegisterDevice(
    io,
    emp,
    session.id,
    { deviceId, deviceName, devicePlatform, userAgent },
    { latitude: lat, longitude: lng, address }
  );

  // Load assigned routes to evaluate
  let routesToEvaluate = [];
  if (session.route_mode === 'single' && session.work_area_id) {
    const rRes = await db.query('SELECT * FROM employee_work_areas WHERE id = $1 AND is_active = true', [session.work_area_id]);
    routesToEvaluate = rRes.rows;
  }
  if (routesToEvaluate.length === 0) {
    const rRes = await db.query('SELECT * FROM employee_work_areas WHERE employee_id = $1 AND is_active = true', [emp.id]);
    routesToEvaluate = rRes.rows;
  }

  const expandedForPing = await expandRoutesWithInsideSubRoutes(routesToEvaluate, emp.company_id);
  const evalRes = evaluateRoutesForPoint(expandedForPing, lat, lng);
  const displayAddr = address || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  const accNum = accuracy !== undefined && accuracy !== null && Number.isFinite(Number(accuracy)) ? Number(accuracy) : null;
  const isReliable = accNum === null || accNum <= 100;

  // Support offline-queued GPS samples with their original recorded timestamp
  const sampleTime = data.recordedAt && !Number.isNaN(Date.parse(data.recordedAt))
    ? new Date(data.recordedAt)
    : new Date();
  const isDelayedSync = Boolean(data.isDelayedSync) || (Date.now() - sampleTime.getTime() > 120000);

  // Check if employee has an active authorized break
  let hasActiveBreak = false;
  try {
    const brRes = await db.query(
      `SELECT id FROM employee_breaks WHERE employee_id = $1 AND ended_at IS NULL LIMIT 1`,
      [emp.id]
    );
    hasActiveBreak = brRes.rows.length > 0;
  } catch (_) {}

  // Check existing open out-of-area incident for this session
  const openExitRes = await db.query(
    `SELECT * FROM work_area_exits
     WHERE session_id = $1 AND return_time IS NULL
     ORDER BY exit_time DESC LIMIT 1`,
    [session.id]
  );
  let openExit = openExitRes.rows[0] || null;
  let eventTriggered = null;

  // PDF GPS State Machine constants (Page 6)
  // Confirmed exit: >= 3 consecutive reliable outside readings spanning >= 120s, gaps <= 60s
  // Confirmed return: >= 2 consecutive reliable inside readings
  const MIN_EXIT_COUNT = 3;
  const MIN_EXIT_SPAN_SEC = 120;
  const MAX_OUTSIDE_GAP_SEC = 60;
  const MIN_RETURN_FIXES = 2;

  let nextOutsideCount = Number(session.consecutive_outside_count || 0);
  let nextFirstOutsideAt = session.first_outside_at ? new Date(session.first_outside_at) : null;
  let nextLastOutsidePingAt = session.last_outside_ping_at ? new Date(session.last_outside_ping_at) : null;
  let nextInsideCount = Number(session.consecutive_inside_count || 0);
  let nextReliableAt = session.last_reliable_gps_at ? new Date(session.last_reliable_gps_at) : null;

  let zoneStatus = session.current_zone_status || 'inside';
  let gpsState = 'inside';

  if (hasActiveBreak) {
    gpsState = 'authorized_break';
    zoneStatus = 'inside';
    // Break pauses exit escalation counters
  } else if (!isReliable) {
    // Uncertain GPS fix -> Checking location (do not confirm exit or return)
    gpsState = 'checking_location';
    zoneStatus = openExit ? 'outside' : 'checking';
  } else {
    nextReliableAt = sampleTime;

    if (evalRes.isOutside) {
      nextInsideCount = 0;

      if (!nextFirstOutsideAt) {
        // First outside reading starts the streak
        nextOutsideCount = 1;
        nextFirstOutsideAt = sampleTime;
      } else {
        // Keep the continuous outside streak alive across delayed pings; only reset on return inside
        nextOutsideCount += 1;
      }
      nextLastOutsidePingAt = sampleTime;
      const spanSec = Math.max(0, Math.round((sampleTime.getTime() - nextFirstOutsideAt.getTime()) / 1000));

      const routeLabel = evalRes.nearestRoute?.route_name || 'Assigned Work Area';

      if (openExit) {
        // Ongoing confirmed exit
        gpsState = 'outside';
        zoneStatus = 'outside';
        const updExit = await db.query(
          `UPDATE work_area_exits
           SET duration_minutes = GREATEST(1, ROUND(EXTRACT(EPOCH FROM ($6::timestamptz - exit_time)) / 60)::int),
               max_distance_m = GREATEST(COALESCE(max_distance_m, 0), $1),
               readings_count = COALESCE(readings_count, 1) + 1,
               span_seconds = GREATEST(COALESCE(span_seconds, 0), $7),
               last_outside_lat = $2,
               last_outside_lng = $3,
               last_outside_address = $4,
               exit_lat = COALESCE(exit_lat, $2),
               exit_lng = COALESCE(exit_lng, $3),
               exit_address = COALESCE(exit_address, $4),
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $5
           RETURNING *`,
          [evalRes.distanceM, lat, lng, displayAddr, openExit.id, sampleTime.toISOString(), spanSec]
        );
        openExit = updExit.rows[0];
      } else if (nextOutsideCount >= MIN_EXIT_COUNT && spanSec >= MIN_EXIT_SPAN_SEC) {
        // CONFIRMED EXIT (>= 3 consecutive reliable outside readings spanning >= 120s)!
        gpsState = 'outside';
        zoneStatus = 'outside';
        const insExit = await db.query(
          `INSERT INTO work_area_exits (
             session_id, employee_id, company_id, branch_id, work_area_id, route_name,
             exit_date, exit_time, duration_minutes,
             exit_lat, exit_lng, exit_address,
             last_outside_lat, last_outside_lng, last_outside_address,
             max_distance_m, device_changed, device_name,
             is_confirmed, readings_count, span_seconds, incident_status
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8::timestamptz, $9, $10, $11, $12, $10, $11, $12, $13, $14, $15, true, $16, $17, 'open')
           RETURNING *`,
          [
            session.id, emp.id, emp.company_id, emp.branch_id,
            evalRes.nearestRoute?.id || session.work_area_id, routeLabel,
            today, nextFirstOutsideAt.toISOString(), Math.max(1, Math.round(spanSec / 60)),
            lat, lng, displayAddr, evalRes.distanceM,
            session.device_changed, deviceName || session.device_name || null,
            nextOutsideCount, spanSec
          ]
        );
        openExit = insExit.rows[0];
        eventTriggered = 'CONFIRMED_EXIT';

        await notifyAdmins(io, emp, {
          alertType: 'OUT_OF_AREA',
          title: `🚨 Confirmed Exit Alert: ${emp.full_name} (${emp.employee_code})`,
          message: `${emp.full_name} (${emp.employee_code}) confirmed OUTSIDE "${routeLabel}" (${Math.round(evalRes.distanceM)}m away, ${nextOutsideCount} readings over ${spanSec}s) at ${displayAddr} (${getISTDisplayTime()} IST).`,
          relatedId: openExit.id,
          extraPayload: {
            routeName: routeLabel,
            distanceM: evalRes.distanceM,
            readingsCount: nextOutsideCount,
            spanSeconds: spanSec,
            latitude: lat,
            longitude: lng,
            address: displayAddr
          }
        });
      } else {
        // Possible exit — awaiting >= 3 readings spanning >= 120s
        gpsState = 'checking_location';
        zoneStatus = 'checking';
        eventTriggered = 'POSSIBLE_EXIT';
      }
    } else {
      // Reliable reading INSIDE the assigned street
      nextOutsideCount = 0;
      nextFirstOutsideAt = null;
      nextLastOutsidePingAt = null;
      nextInsideCount += 1;

      if (openExit) {
        const secondsOpen = (sampleTime.getTime() - new Date(openExit.exit_time).getTime()) / 1000;
        const canClosePreDeclared = openExit.is_pre_declared && secondsOpen > 60;
        if (nextInsideCount >= MIN_RETURN_FIXES || canClosePreDeclared) {
          // 2 consecutive reliable inside fixes -> RETURN CONFIRMED!
          gpsState = 'inside';
          zoneStatus = 'inside';
          const closedRes = await db.query(
            `UPDATE work_area_exits
             SET return_time = $2::timestamptz,
                 duration_minutes = GREATEST(1, ROUND(EXTRACT(EPOCH FROM ($2::timestamptz - exit_time)) / 60)::int),
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $1
             RETURNING *`,
            [openExit.id, sampleTime.toISOString()]
          );
          const closedExit = closedRes.rows[0];
          openExit = null;
          eventTriggered = 'RETURN_CONFIRMED';

          await notifyAdmins(io, emp, {
            alertType: 'RETURNED_TO_AREA',
            title: `✅ Returned to Street: ${emp.full_name} (${emp.employee_code})`,
            message: `${emp.full_name} (${emp.employee_code}) confirmed back inside "${closedExit.route_name || 'Assigned Work Area'}" (2 reliable fixes) at ${getISTDisplayTime()} IST. Time outside: ${closedExit.duration_minutes} min(s).`,
            relatedId: closedExit.id,
            extraPayload: {
              durationMinutes: closedExit.duration_minutes,
              reasonCategory: closedExit.reason_category
            }
          });
        } else {
          // First fix inside — waiting for 2nd fix to confirm return
          gpsState = 'checking_location';
          zoneStatus = 'checking';
          eventTriggered = 'RETURN_PENDING';
        }
      } else {
        gpsState = 'inside';
        zoneStatus = 'inside';
      }
    }
  }

  // Update active session live coordinates, GPS state & streak counters
  const updSess = await db.query(
    `UPDATE work_area_tracking_sessions
     SET current_zone_status = $1,
         gps_state = $10,
         consecutive_outside_count = $11,
         first_outside_at = $12,
         last_outside_ping_at = $13,
         consecutive_inside_count = $14,
         last_reliable_gps_at = $15,
         last_accuracy_m = $16,
         last_lat = $2,
         last_lng = $3,
         last_address = $4,
         last_distance_m = $5,
         last_ping_at = GREATEST(COALESCE(last_ping_at, $17::timestamptz), $17::timestamptz),
         device_changed = CASE WHEN $6 THEN true ELSE device_changed END,
         previous_device_id = CASE WHEN $6 AND previous_device_id IS NULL THEN $7 ELSE previous_device_id END,
         previous_device_name = CASE WHEN $6 AND previous_device_name IS NULL THEN $8 ELSE previous_device_name END,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $9
     RETURNING *`,
    [
      zoneStatus, lat, lng, displayAddr, evalRes.distanceM,
      deviceCheck.deviceChanged,
      deviceCheck.previousDevice?.device_id || null,
      deviceCheck.previousDevice?.device_name || null,
      session.id,
      gpsState,
      nextOutsideCount,
      nextFirstOutsideAt ? nextFirstOutsideAt.toISOString() : null,
      nextLastOutsidePingAt ? nextLastOutsidePingAt.toISOString() : null,
      nextInsideCount,
      nextReliableAt ? nextReliableAt.toISOString() : null,
      accNum,
      sampleTime.toISOString()
    ]
  );
  session = updSess.rows[0];

  // Record GPS trail point (preserving original sample timestamp for offline syncs)
  await db.query(
    `INSERT INTO employee_location_logs (
       session_id, exit_event_id, employee_id, work_area_id, latitude, longitude, accuracy, address,
       distance_from_area_m, is_outside, is_reliable, is_delayed_sync, device_id, recorded_at, synced_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14::timestamptz, CURRENT_TIMESTAMP)`,
    [
      session.id, openExit?.id || null, emp.id,
      evalRes.nearestRoute?.id || session.work_area_id || null,
      lat, lng, accNum, displayAddr,
      evalRes.distanceM, evalRes.isOutside, isReliable, isDelayedSync,
      deviceId || session.device_id || null, sampleTime.toISOString()
    ]
  );

  return {
    trackingActive: true,
    session,
    evaluation: evalRes,
    gpsState,
    isReliable,
    isDelayedSync,
    consecutiveOutsideCount: nextOutsideCount,
    consecutiveInsideCount: nextInsideCount,
    openExit,
    eventTriggered,
    deviceChanged: deviceCheck.deviceChanged || session.device_changed,
    promptReason: Boolean(openExit && !openExit.reason_category)
  };
};

exports.submitReason = async (user, data, io) => {
  await ensureWorkAreaTrackingSchema();
  const emp = await getEmployeeProfile(user);
  const today = getISTToday();

  const { exitId, reasonCategory, reasonRemarks } = data;
  if (!reasonCategory || !String(reasonCategory).trim()) {
    throw new AppError('Please select a Reason Category.', 400);
  }

  let targetExit = null;

  if (exitId) {
    const res = await db.query(
      'SELECT * FROM work_area_exits WHERE id = $1 AND employee_id = $2',
      [exitId, emp.id]
    );
    targetExit = res.rows[0] || null;
  }

  // Otherwise check if there's an active/open exit for today
  if (!targetExit) {
    const openRes = await db.query(
      `SELECT * FROM work_area_exits
       WHERE employee_id = $1 AND return_time IS NULL
       ORDER BY exit_time DESC LIMIT 1`,
      [emp.id]
    );
    targetExit = openRes.rows[0] || null;
  }

  let savedExit;
  if (targetExit) {
    const upd = await db.query(
      `UPDATE work_area_exits
       SET reason_category = $1,
           reason_remarks = $2,
           reason_submitted_at = CURRENT_TIMESTAMP,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $3
       RETURNING *`,
      [String(reasonCategory).trim(), reasonRemarks ? String(reasonRemarks).trim() : null, targetExit.id]
    );
    savedExit = upd.rows[0];
  } else {
    // Employee is pre-declaring a reason before stepping outside their work area
    const sessRes = await db.query(
      `SELECT s.*, w.route_name FROM work_area_tracking_sessions s
       LEFT JOIN employee_work_areas w ON s.work_area_id = w.id
       WHERE s.employee_id = $1 AND s.status = 'active'
       ORDER BY s.started_at DESC LIMIT 1`,
      [emp.id]
    );
    const activeSess = sessRes.rows[0] || null;

    const ins = await db.query(
      `INSERT INTO work_area_exits (
         session_id, employee_id, company_id, branch_id, work_area_id, route_name,
         exit_date, exit_time, duration_minutes,
         exit_lat, exit_lng, exit_address,
         reason_category, reason_remarks, reason_submitted_at, is_pre_declared,
         device_changed, device_name
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP, 0, $8, $9, $10, $11, $12, CURRENT_TIMESTAMP, true, $13, $14)
       RETURNING *`,
      [
        activeSess?.id || null, emp.id, emp.company_id, emp.branch_id,
        activeSess?.work_area_id || null, activeSess?.route_name || 'Assigned Work Area',
        today, activeSess?.last_lat || null, activeSess?.last_lng || null, activeSess?.last_address || null,
        String(reasonCategory).trim(), reasonRemarks ? String(reasonRemarks).trim() : null,
        Boolean(activeSess?.device_changed), activeSess?.device_name || null
      ]
    );
    savedExit = ins.rows[0];
  }

  await notifyAdmins(io, emp, {
    alertType: 'REASON_SUBMITTED',
    title: `📝 Out-of-Area Reason: ${emp.full_name} (${emp.employee_code})`,
    message: `${emp.full_name} (${emp.employee_code}) submitted reason: "${savedExit.reason_category}"${savedExit.reason_remarks ? ` — ${savedExit.reason_remarks}` : ''} (${getISTDisplayTime()} IST).`,
    relatedId: savedExit.id,
    extraPayload: {
      reasonCategory: savedExit.reason_category,
      reasonRemarks: savedExit.reason_remarks
    }
  });

  return savedExit;
};

exports.stopTracking = async (user, data = {}, io) => {
  await ensureWorkAreaTrackingSchema();
  const emp = await getEmployeeProfile(user);

  const { rows: sessRows } = await db.query(
    `SELECT * FROM work_area_tracking_sessions
     WHERE employee_id = $1 AND status = 'active'
     ORDER BY started_at DESC LIMIT 1`,
    [emp.id]
  );

  if (sessRows.length === 0) {
    return { stopped: true, message: 'No active tracking session.' };
  }
  const session = sessRows[0];

  // Close any open out-of-area incident cleanly
  await db.query(
    `UPDATE work_area_exits
     SET return_time = CURRENT_TIMESTAMP,
         duration_minutes = GREATEST(1, ROUND(EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - exit_time)) / 60)::int),
         updated_at = CURRENT_TIMESTAMP
     WHERE session_id = $1 AND return_time IS NULL`,
    [session.id]
  );

  const upd = await db.query(
    `UPDATE work_area_tracking_sessions
     SET status = 'stopped',
         stopped_at = CURRENT_TIMESTAMP,
         last_lat = COALESCE($1, last_lat),
         last_lng = COALESCE($2, last_lng),
         last_address = COALESCE($3, last_address),
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $4
     RETURNING *`,
    [data.latitude || null, data.longitude || null, data.address || null, session.id]
  );

  return { stopped: true, session: upd.rows[0] };
};

// ============================================================================
// ADMIN: LIVE MONITOR, REPORT, TRAIL, REVIEW & DEVICE ALERTS
// ============================================================================

function buildTenantFilter(user, empAlias = 'e', values = []) {
  const role = normalizeRole(user.role);
  const conds = [`${empAlias}.deleted_at IS NULL`];
  if (isBranchAdmin(role)) {
    if (user.id) {
      values.push(user.id);
      conds.push(`${empAlias}.created_by = $${values.length}`);
    } else if (user.branch_id) {
      values.push(user.branch_id);
      conds.push(`${empAlias}.branch_id = $${values.length}`);
    } else {
      conds.push('1 = 0');
    }
  } else if (isTrackerAdmin(role) || user.has_tracker_admin_access) {
    const compId = user.has_tracker_admin_access
      ? (user.tracker_company_id || user.assigned_company_id || user.company_id)
      : (user.assigned_company_id || user.company_id);
    const branchId = user.has_tracker_admin_access
      ? (user.tracker_branch_id || null)
      : (user.assigned_branch_id || null);
    if (compId) {
      values.push(compId);
      conds.push(`${empAlias}.company_id = $${values.length}`);
    } else {
      // Safety: if a Tracker Admin has no company assigned, return zero rows instead of leaking all companies!
      conds.push('1 = 0');
    }
    if (branchId) {
      values.push(branchId);
      conds.push(`${empAlias}.branch_id = $${values.length}`);
    }
  } else if (isBranchAdmin(role) && user.branch_id) {
    values.push(user.branch_id);
    conds.push(`${empAlias}.branch_id = $${values.length}`);
  } else if (isCompanyAdmin(role) && user.company_id) {
    values.push(user.company_id);
    conds.push(`${empAlias}.company_id = $${values.length}`);
  } else if (!isSuperAdmin(role) && user.company_id) {
    values.push(user.company_id);
    conds.push(`${empAlias}.company_id = $${values.length}`);
  }
  return conds;
}

exports.getLiveMonitor = async (user) => {
  await ensureWorkAreaTrackingSchema();
  const today = getISTToday();
  const values = [];
  const conds = buildTenantFilter(user, 'e', values);
  values.push(today);
  // Show TODAY's active sessions PLUS any active night-shift session started within the last 18 hours
  // so employees working across midnight (e.g., 10 PM -> 6 AM) stay continuously tracked!
  conds.push(`s.status = 'active'`);
  conds.push(`(s.tracking_date = $${values.length}::date OR (s.last_ping_at AT TIME ZONE 'Asia/Kolkata')::date = $${values.length}::date OR s.started_at >= NOW() - INTERVAL '18 hours')`);

  const { rows: activeSessions } = await db.query(
    `SELECT s.*,
            e.employee_code,
            e.created_by AS supervisor_id,
            COALESCE(NULLIF(TRIM(COALESCE(sup.first_name, '') || ' ' || COALESCE(sup.last_name, '')), ''), sup.email, 'Admin') AS supervisor_name,
            TRIM(COALESCE(e.first_name, '') || ' ' || COALESCE(e.last_name, '')) AS employee_name,
            d.name AS department_name,
            b.branch_name,
            w.route_name,
            w.radius_m,
            (SELECT ex.reason_category FROM work_area_exits ex WHERE ex.session_id = s.id AND ex.return_time IS NULL ORDER BY ex.exit_time DESC LIMIT 1) AS active_exit_reason,
            (SELECT ex.exit_time FROM work_area_exits ex WHERE ex.session_id = s.id AND ex.return_time IS NULL ORDER BY ex.exit_time DESC LIMIT 1) AS active_exit_time,
            (SELECT ex.duration_minutes FROM work_area_exits ex WHERE ex.session_id = s.id AND ex.return_time IS NULL ORDER BY ex.exit_time DESC LIMIT 1) AS active_exit_duration,
            (SELECT a.check_in_photo FROM attendance a WHERE a.employee_id = s.employee_id AND a.date = s.tracking_date AND a.check_in_photo IS NOT NULL ORDER BY a.created_at DESC LIMIT 1) AS check_in_photo,
            (SELECT f.captures->0->>'photoData' FROM face_enrollment_requests f WHERE f.employee_id = s.employee_id AND f.status = 'approved' ORDER BY f.reviewed_at DESC NULLS LAST, f.created_at DESC LIMIT 1) AS registered_face_photo
     FROM work_area_tracking_sessions s
     JOIN employees e ON s.employee_id = e.id
     LEFT JOIN users sup ON e.created_by = sup.id
     LEFT JOIN departments d ON e.department_id = d.id
     LEFT JOIN branches b ON e.branch_id = b.id
     LEFT JOIN employee_work_areas w ON s.work_area_id = w.id
     WHERE ${conds.join(' AND ')}
     ORDER BY (s.current_zone_status = 'outside') DESC, s.device_changed DESC, s.last_ping_at DESC`,
    values
  );

  // Enrich each active session with ALL assigned routes + FULL-DAY GPS trail (survives breaks & resumes!)
  if (activeSessions.length > 0) {
    const empIds = [...new Set(activeSessions.map((s) => s.employee_id))];

    const [routesRes, trailRes] = await Promise.all([
      db.query(
        `SELECT id, employee_id, route_name, description, latitude, longitude, radius_m, route_type, route_color, coverage_mode, path_points, waypoints
         FROM employee_work_areas
         WHERE employee_id = ANY($1::uuid[]) AND is_active = true
         ORDER BY created_at ASC`,
        [empIds]
      ),
      db.query(
        `SELECT employee_id, session_id, latitude, longitude, accuracy, is_outside, distance_from_area_m, address, recorded_at
         FROM (
           SELECT employee_id, session_id, latitude, longitude, accuracy, is_outside, distance_from_area_m, address, recorded_at,
                  ROW_NUMBER() OVER (PARTITION BY employee_id ORDER BY recorded_at DESC) AS rn
           FROM employee_location_logs
            WHERE employee_id = ANY($1::uuid[])
              AND (
                (recorded_at AT TIME ZONE 'Asia/Kolkata')::date = $2::date
                OR recorded_at >= (
                  SELECT MIN(ws.started_at)
                  FROM work_area_tracking_sessions ws
                  WHERE ws.employee_id = employee_location_logs.employee_id
                    AND ws.status = 'active'
                )
              )
          ) ranked
          WHERE rn <= 800
          ORDER BY recorded_at ASC`,
        [empIds, today]
      )
    ]);

    const routesByEmp = new Map();
    for (const rt of routesRes.rows) {
      const k = String(rt.employee_id);
      if (!routesByEmp.has(k)) routesByEmp.set(k, []);
      routesByEmp.get(k).push({
        ...rt,
        latitude: Number(rt.latitude),
        longitude: Number(rt.longitude),
        radius_m: Number(rt.radius_m || 250),
        route_type: rt.route_type || 'circle',
        coverage_mode: normalizeCoverageMode(rt.coverage_mode, rt.route_type),
        path_points: parsePathPoints(rt.path_points),
        waypoints: parseWaypoints(rt.waypoints)
      });
    }

    // Group full-day trail by EMPLOYEE (not session_id!) so taking a break & resuming NEVER wipes morning route!
    const rawTrailByEmp = new Map();
    for (const pt of trailRes.rows) {
      const k = String(pt.employee_id);
      if (!rawTrailByEmp.has(k)) rawTrailByEmp.set(k, []);
      rawTrailByEmp.get(k).push({
        latitude: Number(pt.latitude),
        longitude: Number(pt.longitude),
        accuracy: pt.accuracy != null ? Number(pt.accuracy) : null,
        is_outside: Boolean(pt.is_outside),
        distance_from_area_m: Number(pt.distance_from_area_m || 0),
        address: pt.address,
        recorded_at: pt.recorded_at
      });
    }

    // Filter out indoor low-accuracy GPS bounce pings (accuracy > 45m) & teleport spikes to eliminate spiderweb lines!
    const cleanGpsTrail = (pts) => {
      if (!pts || pts.length <= 2) return pts || [];
      const accurate = pts.filter((p) => p.accuracy == null || p.accuracy <= 45);
      const source = accurate.length >= 2 ? accurate : pts;
      const cleaned = [];
      for (const p of source) {
        if (cleaned.length === 0) {
          cleaned.push(p);
          continue;
        }
        const prev = cleaned[cleaned.length - 1];
        const stepM = haversineDistanceMeters(prev.latitude, prev.longitude, p.latitude, p.longitude);
        const dtSec = Math.max(1, (new Date(p.recorded_at).getTime() - new Date(prev.recorded_at).getTime()) / 1000);
        // Reject impossible indoor bounce / teleport spikes (e.g. >120m jump in <35s when accuracy > 28m)
        if (p.accuracy != null && p.accuracy > 28 && stepM > 120 && dtSec < 35) {
          continue;
        }
        cleaned.push(p);
      }
      return cleaned;
    };

    for (const s of activeSessions) {
      const baseRoutes = routesByEmp.get(String(s.employee_id)) || [];
      s.assigned_routes = baseRoutes.some((r) => r.coverage_mode === 'inside_route')
        ? await expandRoutesWithInsideSubRoutes(baseRoutes, s.company_id)
        : baseRoutes;
      const rawTr = rawTrailByEmp.get(String(s.employee_id)) || [];
      const tr = rawTr; // Keep ALL exact visited GPS points visible (no filtering)
      let walkedM = 0;
      let outsidePts = 0;
      for (let i = 0; i < tr.length; i++) {
        if (tr[i].is_outside) outsidePts++;
        if (i > 0) {
          const stepM = haversineDistanceMeters(tr[i - 1].latitude, tr[i - 1].longitude, tr[i].latitude, tr[i].longitude);
          // Ignore tiny GPS drift < 2m and impossible jumps > 5000m
          if (stepM >= 2 && stepM <= 5000) walkedM += stepM;
        }
      }
      s.live_trail = tr;
      s.trail = tr; // backward-compatible alias for any UI checking .trail
      s.total_walked_m = Math.round(walkedM);
      s.outside_points_count = outsidePts;
      s.raw_points_count = rawTr.length;

      // 5-minute offline detection (app swiped from recents / GPS off / no network)
      const lastRefMs = s.last_ping_at ? new Date(s.last_ping_at).getTime() : (s.started_at ? new Date(s.started_at).getTime() : Date.now());
      const secsSince = Math.max(0, Math.floor((Date.now() - lastRefMs) / 1000));
      s.seconds_since_ping = secsSince;
      s.offline_minutes = Math.floor(secsSince / 60);
      s.is_offline = secsSince >= 300; // 5+ minutes with no GPS ping
      s.signal_status = s.is_offline ? 'offline' : 'online';
    }
  }

  // Recent unreviewed device alerts
  const alertValues = [];
  const alertConds = buildTenantFilter(user, 'e', alertValues);
  alertConds.push(`da.status = 'unreviewed'`);
  const { rows: pendingDeviceAlerts } = await db.query(
    `SELECT da.*,
            e.employee_code,
            TRIM(COALESCE(e.first_name, '') || ' ' || COALESCE(e.last_name, '')) AS employee_name,
            b.branch_name
     FROM work_area_device_alerts da
     JOIN employees e ON da.employee_id = e.id
     LEFT JOIN branches b ON e.branch_id = b.id
     WHERE ${alertConds.join(' AND ')}
     ORDER BY da.created_at DESC
     LIMIT 25`,
    alertValues
  );

  // Use the same employee assignment and access scope as the live pins. A team
  // remains selectable while all its employees have stopped tracking.
  const teamValues = [];
  const teamScope = buildTenantFilter(user, 'e', teamValues);
  const { rows: supervisors } = await db.query(
    `SELECT DISTINCT e.created_by AS supervisor_id,
            COALESCE(NULLIF(TRIM(CONCAT_WS(' ', sup.first_name, sup.last_name)), ''), sup.email, 'Admin') AS supervisor_name
     FROM employees e
     LEFT JOIN users sup ON sup.id = e.created_by
     WHERE ${teamScope.join(' AND ')} AND e.status = 'active'
     ORDER BY supervisor_name`,
    teamValues
  );

  const offlineCount = activeSessions.filter((s) => Boolean(s.is_offline)).length;
  const outsideCount = activeSessions.filter((s) => s.current_zone_status === 'outside').length;
  const deviceAlertCount = pendingDeviceAlerts.length;

  return {
    summary: {
      activeTrackingCount: activeSessions.length,
      onlineCount: activeSessions.length - offlineCount,
      offlineCount,
      insideCount: activeSessions.length - outsideCount,
      outsideCount,
      deviceAlertCount
    },
    activeSessions,
    supervisors,
    pendingDeviceAlerts
  };
};

// ─── 5-Min Offline Monitor & Auto-Expiry (>18h) for 24x7 / Night-Shift Tracking ──
let _offlineMonitorStarted = false;
let _offlineSchemaReady = false;

async function ensureOfflineMonitorSchema() {
  if (_offlineSchemaReady) return;
  try {
    await db.query(`ALTER TABLE work_area_tracking_sessions ADD COLUMN IF NOT EXISTS offline_notified_at TIMESTAMPTZ`);
    await db.query(`
      CREATE TABLE IF NOT EXISTS work_area_offline_alerts (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        session_id UUID REFERENCES work_area_tracking_sessions(id) ON DELETE CASCADE,
        employee_id UUID REFERENCES employees(id) ON DELETE CASCADE,
        company_id UUID,
        supervisor_id UUID,
        last_ping_at TIMESTAMPTZ,
        offline_minutes INTEGER DEFAULT 5,
        last_lat DOUBLE PRECISION,
        last_lng DOUBLE PRECISION,
        last_address TEXT,
        message TEXT,
        status VARCHAR(30) DEFAULT 'open',
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);
    await db.query(`CREATE INDEX IF NOT EXISTS idx_waoa_emp_created ON work_area_offline_alerts (employee_id, created_at DESC)`);
    _offlineSchemaReady = true;
  } catch (err) {
    console.warn('[OfflineMonitor] schema init warning:', err.message);
  }
}

exports.checkOfflineSessionsAndNotify = async (io) => {
  await ensureWorkAreaTrackingSchema();
  await ensureOfflineMonitorSchema();

  // 1) Auto-close only genuinely forgotten sessions older than 18 hours (never kills night shifts!)
  await db.query(
    `UPDATE work_area_tracking_sessions
     SET status = 'stopped', stopped_at = NOW(), updated_at = NOW()
     WHERE status = 'active' AND started_at < NOW() - INTERVAL '18 hours'`
  ).catch(() => {});

  // 2) Detect active sessions with NO GPS ping for 5+ minutes (app closed / network lost)
  const { rows: silent } = await db.query(
    `SELECT s.id AS session_id, s.employee_id, s.company_id, s.last_ping_at, s.started_at,
            s.last_lat, s.last_lng, s.last_address,
            e.employee_code, e.created_by AS supervisor_id,
            TRIM(COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,'')) AS employee_name
     FROM work_area_tracking_sessions s
     JOIN employees e ON s.employee_id = e.id AND e.deleted_at IS NULL
     WHERE s.status = 'active'
       AND COALESCE(s.last_ping_at, s.started_at) <= NOW() - INTERVAL '5 minutes'
       AND (s.offline_notified_at IS NULL OR s.offline_notified_at < COALESCE(s.last_ping_at, s.started_at))`
  );

  for (const row of silent) {
    const refMs = row.last_ping_at ? new Date(row.last_ping_at).getTime() : new Date(row.started_at).getTime();
    const mins = Math.max(5, Math.floor((Date.now() - refMs) / 60000));
    const msg = `${row.employee_name} (${row.employee_code || ''}) OFFLINE — no GPS signal for ${mins} min (app closed or network lost).`;

    await db.query(
      `INSERT INTO work_area_offline_alerts
         (session_id, employee_id, company_id, supervisor_id, last_ping_at, offline_minutes, last_lat, last_lng, last_address, message)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [row.session_id, row.employee_id, row.company_id, row.supervisor_id, row.last_ping_at || row.started_at, mins, row.last_lat, row.last_lng, row.last_address, msg]
    ).catch(() => {});

    await db.query(
      `UPDATE work_area_tracking_sessions SET offline_notified_at = NOW(), updated_at = NOW() WHERE id = $1`,
      [row.session_id]
    ).catch(() => {});

    if (io) {
      io.emit('work_area:employee_offline', {
        sessionId: row.session_id,
        employeeId: row.employee_id,
        employeeCode: row.employee_code,
        employeeName: row.employee_name,
        supervisorId: row.supervisor_id,
        companyId: row.company_id,
        offlineMinutes: mins,
        lastPingAt: row.last_ping_at || row.started_at,
        lastLat: row.last_lat,
        lastLng: row.last_lng,
        lastAddress: row.last_address,
        message: msg,
        detectedAt: new Date().toISOString(),
      });
    }
  }
  return { checked: silent.length };
};

exports.startOfflineMonitor = (io) => {
  if (_offlineMonitorStarted) return;
  _offlineMonitorStarted = true;
  // First check after 20s, then every 60s
  setTimeout(() => {
    exports.checkOfflineSessionsAndNotify(io).catch((err) => console.warn('[OfflineMonitor]', err.message));
    setInterval(() => {
      exports.checkOfflineSessionsAndNotify(io).catch((err) => console.warn('[OfflineMonitor]', err.message));
    }, 60 * 1000);
  }, 20 * 1000);
  console.log('[OfflineMonitor] Started 5-minute GPS offline detector (18h flexible/night-shift safe)');
};

exports.getReport = async (user, query = {}) => {
  await ensureWorkAreaTrackingSchema();
  const values = [];
  const conds = buildTenantFilter(user, 'e', values);

  if (query.startDate && /^\d{4}-\d{2}-\d{2}$/.test(query.startDate)) {
    values.push(query.startDate);
    conds.push(`ex.exit_date >= $${values.length}`);
  }
  if (query.endDate && /^\d{4}-\d{2}-\d{2}$/.test(query.endDate)) {
    values.push(query.endDate);
    conds.push(`ex.exit_date <= $${values.length}`);
  }
  if (query.employeeId) {
    values.push(query.employeeId);
    conds.push(`ex.employee_id = $${values.length}`);
  }
  if (query.status === 'outside') {
    conds.push(`ex.return_time IS NULL`);
  } else if (query.status === 'reason_submitted') {
    conds.push(`ex.reason_category IS NOT NULL`);
  } else if (query.status === 'reason_pending') {
    conds.push(`ex.reason_category IS NULL`);
  } else if (query.status === 'approved' || query.status === 'flagged' || query.status === 'pending') {
    values.push(query.status);
    conds.push(`ex.admin_status = $${values.length}`);
  }
  if (String(query.onlyDeviceChanged) === 'true') {
    conds.push(`ex.device_changed = true`);
  }

  const { rows } = await db.query(
    `SELECT ex.*,
            e.employee_code,
            TRIM(COALESCE(e.first_name, '') || ' ' || COALESCE(e.last_name, '')) AS employee_name,
            d.name AS department_name,
            b.branch_name,
            COALESCE(
              CASE
                WHEN ex.return_time IS NULL THEN GREATEST(1, ROUND(EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - ex.exit_time)) / 60)::int)
                ELSE ex.duration_minutes
              END, 0
            ) AS computed_duration_minutes,
            (SELECT COUNT(*)::int FROM employee_location_logs l WHERE l.exit_event_id = ex.id) AS trail_points_count
     FROM work_area_exits ex
     JOIN employees e ON ex.employee_id = e.id
     LEFT JOIN departments d ON e.department_id = d.id
     LEFT JOIN branches b ON e.branch_id = b.id
     WHERE ${conds.join(' AND ')}
     ORDER BY ex.exit_time DESC
     LIMIT 500`,
    values
  );

  const totalExits = rows.length;
  const currentlyOutside = rows.filter((r) => !r.return_time).length;
  const withReason = rows.filter((r) => !!r.reason_category).length;
  const withoutReason = totalExits - withReason;
  const totalOutsideMinutes = rows.reduce((sum, r) => sum + (Number(r.computed_duration_minutes) || 0), 0);

  return {
    summary: {
      totalExits,
      currentlyOutside,
      withReason,
      withoutReason,
      totalOutsideMinutes
    },
    records: rows
  };
};

exports.getExitTrail = async (user, exitId) => {
  await ensureWorkAreaTrackingSchema();
  const { rows: exitRows } = await db.query(
    `SELECT ex.*, e.employee_code,
            TRIM(COALESCE(e.first_name, '') || ' ' || COALESCE(e.last_name, '')) AS employee_name
     FROM work_area_exits ex
     JOIN employees e ON ex.employee_id = e.id
     WHERE ex.id = $1`,
    [exitId]
  );
  if (exitRows.length === 0) {
    throw new AppError('Exit incident not found.', 404);
  }
  const exitRecord = exitRows[0];

  const { rows: logs } = await db.query(
    `SELECT * FROM employee_location_logs
     WHERE exit_event_id = $1 OR (session_id = $2 AND is_outside = true)
     ORDER BY recorded_at ASC`,
    [exitId, exitRecord.session_id]
  );

  return { exitRecord, trail: logs };
};

exports.reviewExit = async (user, exitId, data) => {
  await ensureWorkAreaTrackingSchema();
  const status = data.adminStatus || data.status;
  if (!['approved', 'flagged', 'pending'].includes(status)) {
    throw new AppError('Invalid review status. Use approved, flagged, or pending.', 400);
  }
  const { rows } = await db.query(
    `UPDATE work_area_exits
     SET admin_status = $1,
         admin_remarks = COALESCE($2, admin_remarks),
         reviewed_by = $3,
         reviewed_at = CURRENT_TIMESTAMP,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $4
     RETURNING *`,
    [status, data.adminRemarks || null, user.id, exitId]
  );
  if (rows.length === 0) {
    throw new AppError('Exit incident not found.', 404);
  }
  return rows[0];
};

exports.listDeviceAlerts = async (user) => {
  await ensureWorkAreaTrackingSchema();
  const values = [];
  const conds = buildTenantFilter(user, 'e', values);

  const { rows } = await db.query(
    `SELECT da.*,
            e.employee_code,
            TRIM(COALESCE(e.first_name, '') || ' ' || COALESCE(e.last_name, '')) AS employee_name,
            d.name AS department_name,
            b.branch_name
     FROM work_area_device_alerts da
     JOIN employees e ON da.employee_id = e.id
     LEFT JOIN departments d ON e.department_id = d.id
     LEFT JOIN branches b ON e.branch_id = b.id
     WHERE ${conds.join(' AND ')}
     ORDER BY (da.status = 'unreviewed') DESC, da.created_at DESC
     LIMIT 200`,
    values
  );
  return rows;
};

exports.resolveDeviceAlert = async (user, alertId, data) => {
  await ensureWorkAreaTrackingSchema();
  const action = data.action || 'approved_new_device';
  if (!['approved_new_device', 'flagged'].includes(action)) {
    throw new AppError('Invalid action. Use approved_new_device or flagged.', 400);
  }

  const res = await db.query('SELECT * FROM work_area_device_alerts WHERE id = $1', [alertId]);
  if (res.rows.length === 0) {
    throw new AppError('Device alert not found.', 404);
  }
  const alert = res.rows[0];

  // If Admin approves the new phone, bind it as the employee's new trusted primary device
  // AND release the old device lock so the employee can immediately log in on the new phone!
  if (action === 'approved_new_device' && alert.new_device_id) {
    await db.query(
      `INSERT INTO employee_registered_devices (employee_id, device_id, device_name, device_platform, user_agent, updated_by, last_seen_at, approval_status, revocation_reason)
       VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP, 'approved', NULL)
       ON CONFLICT (employee_id) DO UPDATE SET
         device_id = EXCLUDED.device_id,
         device_name = EXCLUDED.device_name,
         device_platform = EXCLUDED.device_platform,
         user_agent = EXCLUDED.user_agent,
         updated_by = EXCLUDED.updated_by,
         approval_status = 'approved',
         revocation_reason = NULL,
         last_seen_at = CURRENT_TIMESTAMP`,
      [alert.employee_id, alert.new_device_id, alert.new_device_name, alert.new_device_platform, alert.new_user_agent, user.id]
    );
    // Invalidate old lost phone's active_session_id and bind the new approved device ID
    await db.query(
      `UPDATE employees
       SET active_session_id = NULL,
           active_device_id = $2,
           active_device_name = $3,
           active_session_started_at = NULL
       WHERE id = $1`,
      [alert.employee_id, alert.new_device_id, alert.new_device_name || 'Approved New Device']
    );
    // Auto-approve any duplicate pending alerts for the same employee + new device
    await db.query(
      `UPDATE work_area_device_alerts
       SET status = 'approved_new_device',
           admin_remarks = COALESCE($1, admin_remarks),
           reviewed_by = $2,
           reviewed_at = CURRENT_TIMESTAMP
       WHERE employee_id = $3 AND new_device_id = $4 AND status = 'unreviewed' AND id <> $5`,
      [data.adminRemarks || 'Approved with device-change request', user.id, alert.employee_id, alert.new_device_id, alertId]
    );
  }

  const { rows } = await db.query(
    `UPDATE work_area_device_alerts
     SET status = $1,
         admin_remarks = COALESCE($2, admin_remarks),
         reviewed_by = $3,
         reviewed_at = CURRENT_TIMESTAMP
     WHERE id = $4
     RETURNING *`,
    [action, data.adminRemarks || null, user.id, alertId]
  );

  return rows[0];
};

exports.resetEmployeeDevice = async (user, employeeId) => {
  await ensureWorkAreaTrackingSchema();
  await db.query('DELETE FROM employee_registered_devices WHERE employee_id = $1', [employeeId]);
  await clearActiveSession(employeeId);
  return { employeeId, reset: true };
};

exports.fieldEmployeeLogout = async (user) => {
  await ensureWorkAreaTrackingSchema();
  if (user?.employee_id) {
    await clearActiveSession(user.employee_id);
  }
  return { loggedOut: true };
};

exports.recordClientFaceLog = async (user, body = {}) => {
  await ensureWorkAreaTrackingSchema();
  const empId = user?.employee_id || null;
  let companyId = user?.company_id || null;
  let branchId = user?.branch_id || null;
  let supId = null;
  if (empId) {
    const r = await db.query('SELECT company_id, branch_id, created_by FROM employees WHERE id = $1 LIMIT 1', [empId]);
    if (r.rows[0]) {
      companyId = companyId || r.rows[0].company_id;
      branchId = branchId || r.rows[0].branch_id;
      supId = r.rows[0].created_by || null;
    }
  }
  return logFaceAttempt({
    companyId,
    branchId,
    employeeId: empId,
    supervisorUserId: supId,
    attemptType: body.attemptType || 'self_punch_in',
    status: 'failed',
    livenessVerified: false,
    latitude: body.latitude ?? null,
    longitude: body.longitude ?? null,
    address: body.address || null,
    deviceId: body.deviceId || null,
    deviceName: body.deviceName || null,
    reason: body.reason || 'Face scan failed',
    markedBy: user?.id || null,
  });
};

// ============================================================================
// TRACKER PORTAL: SAFE EMPLOYEE LOOKUP (NO SENSITIVE PAYROLL/SALARY FIELDS)
// ============================================================================

exports.listTrackingEmployees = async (user) => {
  await ensureWorkAreaTrackingSchema();
  const values = [];
  const conds = buildTenantFilter(user, 'e', values);
  conds.push(`e.status = 'active'`);

  const { rows } = await db.query(
    `SELECT e.id, e.company_id, e.branch_id, e.employee_code, e.first_name, e.last_name,
            TRIM(COALESCE(e.first_name, '') || ' ' || COALESCE(e.last_name, '')) AS full_name,
            d.name AS department_name,
            b.branch_name,
            (SELECT COUNT(*)::int FROM employee_work_areas w WHERE w.employee_id = e.id AND w.is_active = true) AS assigned_routes_count
     FROM employees e
     LEFT JOIN departments d ON e.department_id = d.id
     LEFT JOIN branches b ON e.branch_id = b.id
     WHERE ${conds.join(' AND ')}
     ORDER BY e.employee_code ASC, e.first_name ASC`,
    values
  );
  return rows;
};

// ============================================================================
// TRACKER PORTAL: RIDE SCHEDULING & COMPLETION TRACKING
// ============================================================================

function parseHHMMToMinutes(hhmm) {
  const m = String(hhmm || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

function getISTCurrentMinutes() {
  const now = moment().tz(TZ);
  return now.hours() * 60 + now.minutes();
}

function enumerateDates(startYMD, endYMD) {
  const start = moment.tz(startYMD, 'YYYY-MM-DD', TZ);
  const end = moment.tz(endYMD || startYMD, 'YYYY-MM-DD', TZ);
  if (!start.isValid() || !end.isValid()) return [];
  const dates = [];
  const cur = start.clone();
  let safety = 0;
  while (cur.isSameOrBefore(end, 'day') && safety < 31) {
    dates.push(cur.format('YYYY-MM-DD'));
    cur.add(1, 'day');
    safety++;
  }
  return dates;
}

function computeScheduleProgress(sc, logs, todayYMD, nowMinutes) {
  const completedLogs = logs.filter((l) => l.status === 'completed');
  const activeRide = logs.find((l) => l.status === 'in_progress') || null;
  const completedCount = completedLogs.length;
  const targetRides = Number(sc.target_rides) || 1;
  const totalRouteMinutes = completedLogs.reduce((sum, l) => sum + (Number(l.duration_minutes) || 0), 0);
  const onTimeCompletedCount = completedLogs.filter((l) => l.is_on_time !== false).length;
  const delayedRideCount = completedLogs.filter((l) => l.is_on_time === false).length;

  const schedDate = typeof sc.schedule_date === 'string'
    ? sc.schedule_date.slice(0, 10)
    : moment(sc.schedule_date).tz(TZ).format('YYYY-MM-DD');

  const endWindowMin = parseHHMMToMinutes(sc.allowed_end_time);
  const isPastDeadline =
    schedDate < todayYMD ||
    (schedDate === todayYMD && endWindowMin !== null && nowMinutes > endWindowMin);

  let completionStatus = 'NOT_STARTED';
  if (completedCount >= targetRides) {
    completionStatus = delayedRideCount > 0 ? 'COMPLETED_LATE' : 'ALL_COMPLETED';
  } else if (isPastDeadline) {
    completionStatus = 'DELAYED';
  } else if (activeRide || completedCount > 0) {
    completionStatus = 'IN_PROGRESS';
  }

  const firstStartedAt = logs.length > 0 ? logs[0].started_at : null;
  const lastCompletedAt = completedLogs.length > 0 ? completedLogs[completedLogs.length - 1].completed_at : null;

  return {
    ...sc,
    schedule_date: schedDate,
    target_rides: targetRides,
    completed_rides: completedCount,
    remaining_rides: Math.max(0, targetRides - completedCount),
    all_completed: completedCount >= targetRides,
    active_ride: activeRide,
    total_route_minutes: totalRouteMinutes,
    avg_ride_minutes: completedCount > 0 ? Math.round(totalRouteMinutes / completedCount) : 0,
    on_time_rides: onTimeCompletedCount,
    delayed_rides: delayedRideCount,
    first_started_at: firstStartedAt,
    last_completed_at: lastCompletedAt,
    completion_status: completionStatus,
    ride_logs: logs
  };
}

exports.listRideSchedules = async (user, query = {}) => {
  await ensureWorkAreaTrackingSchema();
  const today = getISTToday();
  const nowMinutes = getISTCurrentMinutes();
  const startDate = query.startDate && /^\d{4}-\d{2}-\d{2}$/.test(query.startDate) ? query.startDate : today;
  const endDate = query.endDate && /^\d{4}-\d{2}-\d{2}$/.test(query.endDate) ? query.endDate : startDate;

  const values = [];
  const conds = buildTenantFilter(user, 'e', values);
  conds.push(`rs.is_active = true`);
  values.push(startDate);
  conds.push(`rs.schedule_date >= $${values.length}`);
  values.push(endDate);
  conds.push(`rs.schedule_date <= $${values.length}`);

  if (query.employeeId) {
    values.push(query.employeeId);
    conds.push(`rs.employee_id = $${values.length}`);
  }
  if (query.routeName) {
    values.push(query.routeName);
    conds.push(`LOWER(rs.route_name) = LOWER($${values.length})`);
  }

  const { rows: schedules } = await db.query(
    `SELECT rs.*,
            e.employee_code,
            TRIM(COALESCE(e.first_name, '') || ' ' || COALESCE(e.last_name, '')) AS employee_name,
            d.name AS department_name,
            b.branch_name
     FROM employee_ride_schedules rs
     JOIN employees e ON rs.employee_id = e.id
     LEFT JOIN departments d ON e.department_id = d.id
     LEFT JOIN branches b ON e.branch_id = b.id
     WHERE ${conds.join(' AND ')}
     ORDER BY rs.schedule_date DESC, rs.allowed_start_time ASC, e.employee_code ASC`,
    values
  );

  if (schedules.length === 0) return [];

  const schedIds = schedules.map((s) => s.id);
  const { rows: logs } = await db.query(
    `SELECT * FROM employee_ride_logs
     WHERE schedule_id = ANY($1::uuid[])
     ORDER BY ride_number ASC, started_at ASC`,
    [schedIds]
  );

  const logsBySched = new Map();
  for (const l of logs) {
    const k = String(l.schedule_id);
    if (!logsBySched.has(k)) logsBySched.set(k, []);
    logsBySched.get(k).push(l);
  }

  return schedules.map((sc) =>
    computeScheduleProgress(sc, logsBySched.get(String(sc.id)) || [], today, nowMinutes)
  );
};

exports.createRideSchedule = async (user, data) => {
  await ensureWorkAreaTrackingSchema();
  const role = normalizeRole(user.role);
  const {
    employeeId,
    workAreaId,
    routeName,
    scheduleDate,
    endDate,
    targetRides,
    allowedStartTime = '09:00',
    allowedEndTime = '18:00',
    maxMinutesPerRide,
    notes
  } = data;

  if (!employeeId) {
    throw new AppError('Please select an Employee.', 400);
  }
  const ridesCount = Math.max(1, Math.min(50, Number(targetRides || 1)));
  if (!Number.isFinite(ridesCount)) {
    throw new AppError('Valid Target Rides count (1–50) is required.', 400);
  }

  const startMin = parseHHMMToMinutes(allowedStartTime);
  const endMin = parseHHMMToMinutes(allowedEndTime);
  if (startMin === null || endMin === null) {
    throw new AppError('Allowed Start Time and End Time must be in HH:MM format (e.g. 09:00 and 18:00).', 400);
  }
  if (endMin <= startMin) {
    throw new AppError('Allowed End Time must be later than Allowed Start Time.', 400);
  }

  const empRes = await db.query(
    'SELECT id, company_id, branch_id, employee_code, first_name, last_name FROM employees WHERE id = $1 AND deleted_at IS NULL',
    [employeeId]
  );
  if (empRes.rows.length === 0) {
    throw new AppError('Employee not found.', 404);
  }
  const emp = empRes.rows[0];

  const assignedCompId = user.assigned_company_id || user.company_id;
  const assignedBranchId = user.assigned_branch_id || null;

  if (isTrackerAdmin(role)) {
    if (!assignedCompId || emp.company_id !== assignedCompId) {
      throw new AppError('You can only assign rides to employees in your assigned company.', 403);
    }
    if (assignedBranchId && emp.branch_id !== assignedBranchId) {
      throw new AppError('You can only assign rides to employees in your assigned branch.', 403);
    }
  } else if (isBranchAdmin(role) && user.branch_id && emp.branch_id !== user.branch_id) {
    throw new AppError('You can only assign rides to employees in your branch.', 403);
  } else if (isCompanyAdmin(role) && user.company_id && emp.company_id !== user.company_id) {
    throw new AppError('You can only assign rides to employees in your company.', 403);
  }

  let resolvedRouteId = null;
  let resolvedRouteName = String(routeName || '').trim();
  if (workAreaId && workAreaId !== 'ALL') {
    const rtRes = await db.query(
      'SELECT id, route_name FROM employee_work_areas WHERE id = $1 AND employee_id = $2 AND is_active = true',
      [workAreaId, emp.id]
    );
    if (rtRes.rows.length === 0) {
      throw new AppError('Selected route is not assigned to this employee.', 400);
    }
    resolvedRouteId = rtRes.rows[0].id;
    resolvedRouteName = rtRes.rows[0].route_name;
  } else if (!resolvedRouteName) {
    resolvedRouteName = 'All Assigned Routes';
  }

  const startYMD = scheduleDate && /^\d{4}-\d{2}-\d{2}$/.test(scheduleDate) ? scheduleDate : getISTToday();
  const endYMD = endDate && /^\d{4}-\d{2}-\d{2}$/.test(endDate) ? endDate : startYMD;
  const dates = enumerateDates(startYMD, endYMD);
  if (dates.length === 0) {
    throw new AppError('Invalid schedule date range.', 400);
  }

  const maxPerRide = maxMinutesPerRide ? Math.max(5, Number(maxMinutesPerRide)) : null;
  const created = [];
  for (const dt of dates) {
    const { rows } = await db.query(
      `INSERT INTO employee_ride_schedules (
         employee_id, company_id, branch_id, work_area_id, route_name,
         schedule_date, target_rides, allowed_start_time, allowed_end_time,
         max_minutes_per_ride, notes, is_active, created_by
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, true, $12)
       RETURNING *`,
      [
        emp.id, emp.company_id, emp.branch_id, resolvedRouteId, resolvedRouteName,
        dt, ridesCount, String(allowedStartTime).trim(), String(allowedEndTime).trim(),
        maxPerRide, notes ? String(notes).trim() : null, user.id
      ]
    );
    created.push(rows[0]);
  }

  return { schedules: created, count: created.length };
};

exports.updateRideSchedule = async (user, scheduleId, data) => {
  await ensureWorkAreaTrackingSchema();
  const existing = await db.query('SELECT * FROM employee_ride_schedules WHERE id = $1', [scheduleId]);
  if (existing.rows.length === 0) {
    throw new AppError('Ride schedule not found.', 404);
  }
  const cur = existing.rows[0];

  const targetRides = data.targetRides !== undefined ? Math.max(1, Math.min(50, Number(data.targetRides))) : cur.target_rides;
  const allowedStartTime = data.allowedStartTime !== undefined ? String(data.allowedStartTime).trim() : cur.allowed_start_time;
  const allowedEndTime = data.allowedEndTime !== undefined ? String(data.allowedEndTime).trim() : cur.allowed_end_time;
  const maxMinutesPerRide = data.maxMinutesPerRide !== undefined
    ? (data.maxMinutesPerRide ? Math.max(5, Number(data.maxMinutesPerRide)) : null)
    : cur.max_minutes_per_ride;
  const notes = data.notes !== undefined ? data.notes : cur.notes;

  const { rows } = await db.query(
    `UPDATE employee_ride_schedules
     SET target_rides = $1, allowed_start_time = $2, allowed_end_time = $3,
         max_minutes_per_ride = $4, notes = $5, updated_at = CURRENT_TIMESTAMP
     WHERE id = $6
     RETURNING *`,
    [targetRides, allowedStartTime, allowedEndTime, maxMinutesPerRide, notes, scheduleId]
  );
  return rows[0];
};

exports.deleteRideSchedule = async (user, scheduleId) => {
  await ensureWorkAreaTrackingSchema();
  const { rowCount } = await db.query('DELETE FROM employee_ride_schedules WHERE id = $1', [scheduleId]);
  if (rowCount === 0) {
    throw new AppError('Ride schedule not found.', 404);
  }
  return { id: scheduleId };
};

// ─── ESS: Start Ride & Complete Ride ────────────────────────────────────────

exports.startRide = async (user, data, io) => {
  await ensureWorkAreaTrackingSchema();
  const emp = await getEmployeeProfile(user);
  const today = getISTToday();

  const { scheduleId, latitude, longitude, accuracy, address, deviceId, deviceName, devicePlatform, userAgent } = data;
  if (!scheduleId) {
    throw new AppError('Ride schedule ID is required.', 400);
  }

  const lat = Number(latitude);
  const lng = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw new AppError('Live GPS coordinates are required to start a ride.', 400);
  }

  const scRes = await db.query(
    `SELECT * FROM employee_ride_schedules
     WHERE id = $1 AND employee_id = $2 AND is_active = true`,
    [scheduleId, emp.id]
  );
  if (scRes.rows.length === 0) {
    throw new AppError('Assigned ride schedule not found.', 404);
  }
  const schedule = scRes.rows[0];

  // Ensure no ride is already in progress on this schedule
  const existingLogs = await db.query(
    `SELECT * FROM employee_ride_logs WHERE schedule_id = $1 ORDER BY ride_number ASC`,
    [schedule.id]
  );
  const activeRide = existingLogs.rows.find((l) => l.status === 'in_progress');
  if (activeRide) {
    throw new AppError(`Ride #${activeRide.ride_number} is already in progress. Please complete it first.`, 400);
  }

  const completedCount = existingLogs.rows.filter((l) => l.status === 'completed').length;
  if (completedCount >= Number(schedule.target_rides)) {
    throw new AppError(`You have already completed all ${schedule.target_rides} assigned rides for this route today!`, 400);
  }

  // Ensure an active work area tracking session exists (auto-start if idle!)
  let activeSession = null;
  const sessRes = await db.query(
    `SELECT * FROM work_area_tracking_sessions
     WHERE employee_id = $1 AND status = 'active'
     ORDER BY started_at DESC LIMIT 1`,
    [emp.id]
  );

  if (sessRes.rows.length > 0) {
    activeSession = sessRes.rows[0];
  } else {
    // Auto-start tracking session for the ride's route (or ALL routes)
    const started = await exports.startTracking(
      user,
      {
        workAreaId: schedule.work_area_id || 'ALL',
        latitude: lat,
        longitude: lng,
        accuracy,
        address,
        deviceId,
        deviceName,
        devicePlatform,
        userAgent
      },
      io
    );
    activeSession = started.session;
  }

  const nextRideNumber = completedCount + 1;
  const displayAddr = address || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

  const { rows } = await db.query(
    `INSERT INTO employee_ride_logs (
       schedule_id, session_id, employee_id, company_id, branch_id,
       work_area_id, route_name, ride_number, ride_date,
       started_at, start_lat, start_lng, start_address, status
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, CURRENT_TIMESTAMP, $10, $11, $12, 'in_progress')
     RETURNING *`,
    [
      schedule.id, activeSession?.id || null, emp.id, emp.company_id, emp.branch_id,
      schedule.work_area_id, schedule.route_name, nextRideNumber, today,
      lat, lng, displayAddr
    ]
  );

  return {
    ride: rows[0],
    session: activeSession,
    message: `Ride #${nextRideNumber} of ${schedule.target_rides} started on "${schedule.route_name}"!`
  };
};

exports.completeRide = async (user, data, io) => {
  await ensureWorkAreaTrackingSchema();
  const emp = await getEmployeeProfile(user);

  const { rideId, scheduleId, latitude, longitude, address, remarks } = data;
  const lat = latitude != null ? Number(latitude) : null;
  const lng = longitude != null ? Number(longitude) : null;

  let rideRow = null;
  if (rideId) {
    const r = await db.query(
      `SELECT * FROM employee_ride_logs WHERE id = $1 AND employee_id = $2 AND status = 'in_progress'`,
      [rideId, emp.id]
    );
    rideRow = r.rows[0] || null;
  } else if (scheduleId) {
    const r = await db.query(
      `SELECT * FROM employee_ride_logs WHERE schedule_id = $1 AND employee_id = $2 AND status = 'in_progress' ORDER BY started_at DESC LIMIT 1`,
      [scheduleId, emp.id]
    );
    rideRow = r.rows[0] || null;
  }

  if (!rideRow) {
    throw new AppError('No active ride found in progress.', 404);
  }

  const scRes = await db.query('SELECT * FROM employee_ride_schedules WHERE id = $1', [rideRow.schedule_id]);
  const schedule = scRes.rows[0];

  const durationMins = Math.max(
    1,
    Math.round((Date.now() - new Date(rideRow.started_at).getTime()) / 60000)
  );

  // Check if completed within allowed_end_time & max_minutes_per_ride
  const nowMinutes = getISTCurrentMinutes();
  const endWindowMin = parseHHMMToMinutes(schedule?.allowed_end_time);
  let isOnTime = true;
  if (endWindowMin !== null && nowMinutes > endWindowMin) {
    isOnTime = false;
  }
  if (schedule?.max_minutes_per_ride && durationMins > Number(schedule.max_minutes_per_ride)) {
    isOnTime = false;
  }

  // Check if any out-of-area exits happened during this ride window
  const exitCheck = await db.query(
    `SELECT COUNT(*)::int AS cnt FROM work_area_exits
     WHERE employee_id = $1 AND exit_time >= $2`,
    [emp.id, rideRow.started_at]
  );
  const wasOutside = (exitCheck.rows[0]?.cnt || 0) > 0;

  const displayAddr = address || (lat != null && lng != null ? `${lat.toFixed(5)}, ${lng.toFixed(5)}` : null);

  const { rows: updatedRows } = await db.query(
    `UPDATE employee_ride_logs
     SET completed_at = CURRENT_TIMESTAMP,
         duration_minutes = $1,
         end_lat = $2,
         end_lng = $3,
         end_address = $4,
         status = 'completed',
         is_on_time = $5,
         was_outside_during_ride = $6,
         remarks = $7,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $8
     RETURNING *`,
    [durationMins, lat, lng, displayAddr, isOnTime, wasOutside, remarks ? String(remarks).trim() : null, rideRow.id]
  );
  const completedRide = updatedRows[0];

  // Check if employee has now completed ALL assigned rides on this schedule
  const countRes = await db.query(
    `SELECT COUNT(*)::int AS cnt FROM employee_ride_logs
     WHERE schedule_id = $1 AND status = 'completed'`,
    [rideRow.schedule_id]
  );
  const totalDone = countRes.rows[0]?.cnt || 0;
  const targetRides = Number(schedule?.target_rides || 1);
  const allCompleted = totalDone >= targetRides;

  if (allCompleted) {
    await notifyAdmins(io, emp, {
      alertType: 'ALL_RIDES_COMPLETED',
      title: `🎉 All Rides Completed: ${emp.full_name} (${emp.employee_code})`,
      message: `${emp.full_name} (${emp.employee_code}) completed all ${totalDone}/${targetRides} rides on "${schedule?.route_name || 'Assigned Route'}" (${getISTDisplayTime()} IST)${isOnTime ? ' — On Time ✅' : ' — Delayed ⏰'}.`,
      relatedId: schedule?.id || completedRide.id,
      extraPayload: {
        routeName: schedule?.route_name,
        completedRides: totalDone,
        targetRides,
        isOnTime
      }
    });
  }

  return {
    ride: completedRide,
    completedRides: totalDone,
    targetRides,
    allCompleted,
    isOnTime,
    message: allCompleted
      ? `🎉 All ${totalDone}/${targetRides} rides completed on "${schedule?.route_name}"!`
      : `✅ Ride #${completedRide.ride_number} completed (${durationMins} mins). ${targetRides - totalDone} ride(s) remaining.`
  };
};

// ============================================================================
// TRACKER DASHBOARD: AREA-WISE EMPLOYEE COUNTS + RIDE COMPLETION BOARD
// ============================================================================

exports.getDashboardSummary = async (user, query = {}) => {
  await ensureWorkAreaTrackingSchema();
  const targetDate = query.date && /^\d{4}-\d{2}-\d{2}$/.test(query.date) ? query.date : getISTToday();
  const today = getISTToday();
  const nowMinutes = getISTCurrentMinutes();

  const [liveData, allRoutes, daySchedules] = await Promise.all([
    exports.getLiveMonitor(user),
    exports.listRoutes(user),
    exports.listRideSchedules(user, { startDate: targetDate, endDate: targetDate })
  ]);

  const activeByEmp = new Map();
  for (const s of liveData.activeSessions || []) {
    activeByEmp.set(String(s.employee_id), s);
  }

  // 1) Area / Route-Wise Employee Counts (how many employees are assigned & live on each track!)
  const areaMap = new Map();
  const ensureArea = (rawName) => {
    const label = String(rawName || 'Assigned Area').trim();
    const key = label.toLowerCase();
    if (!areaMap.has(key)) {
      areaMap.set(key, {
        areaName: label,
        assignedEmployeeIds: new Set(),
        activeEmployeeIds: new Set(),
        insideEmployeeIds: new Set(),
        outsideEmployeeIds: new Set(),
        ridesTarget: 0,
        ridesCompleted: 0,
        allCompletedEmployees: new Set(),
        employees: []
      });
    }
    return areaMap.get(key);
  };

  for (const rt of allRoutes) {
    const area = ensureArea(rt.route_name);
    const empId = String(rt.employee_id);
    if (!area.assignedEmployeeIds.has(empId)) {
      area.assignedEmployeeIds.add(empId);
      const sess = activeByEmp.get(empId);
      let liveStatus = 'IDLE';
      if (sess) {
        area.activeEmployeeIds.add(empId);
        if (sess.current_zone_status === 'outside') {
          area.outsideEmployeeIds.add(empId);
          liveStatus = 'OUTSIDE';
        } else {
          area.insideEmployeeIds.add(empId);
          liveStatus = 'INSIDE';
        }
      }
      area.employees.push({
        employeeId: rt.employee_id,
        employeeCode: rt.employee_code,
        employeeName: rt.employee_name,
        liveStatus
      });
    }
  }

  for (const sc of daySchedules) {
    const area = ensureArea(sc.route_name);
    const empId = String(sc.employee_id);
    area.ridesTarget += Number(sc.target_rides) || 0;
    area.ridesCompleted += Number(sc.completed_rides) || 0;
    if (sc.all_completed) {
      area.allCompletedEmployees.add(empId);
    }
    if (!area.assignedEmployeeIds.has(empId)) {
      area.assignedEmployeeIds.add(empId);
      const sess = activeByEmp.get(empId);
      const liveStatus = sess ? (sess.current_zone_status === 'outside' ? 'OUTSIDE' : 'INSIDE') : 'IDLE';
      if (sess) {
        area.activeEmployeeIds.add(empId);
        if (liveStatus === 'OUTSIDE') area.outsideEmployeeIds.add(empId);
        else area.insideEmployeeIds.add(empId);
      }
      area.employees.push({
        employeeId: sc.employee_id,
        employeeCode: sc.employee_code,
        employeeName: sc.employee_name,
        liveStatus
      });
    }
  }

  const areaCounts = Array.from(areaMap.values())
    .map((a) => ({
      areaName: a.areaName,
      assignedEmployeesCount: a.assignedEmployeeIds.size,
      activeEmployeesCount: a.activeEmployeeIds.size,
      insideCount: a.insideEmployeeIds.size,
      outsideCount: a.outsideEmployeeIds.size,
      ridesTarget: a.ridesTarget,
      ridesCompleted: a.ridesCompleted,
      allCompletedEmployeesCount: a.allCompletedEmployees.size,
      employees: a.employees
    }))
    .sort((a, b) => b.assignedEmployeesCount - a.assignedEmployeesCount);

  // 2) Employee Ride Completion Board
  const rideBoard = daySchedules.map((sc) => {
    const sess = activeByEmp.get(String(sc.employee_id));
    return {
      ...sc,
      live_tracking: Boolean(sess),
      live_zone_status: sess ? sess.current_zone_status : 'idle',
      last_address: sess?.last_address || null
    };
  });

  const totalRidesTarget = daySchedules.reduce((s, r) => s + (Number(r.target_rides) || 0), 0);
  const totalRidesCompleted = daySchedules.reduce((s, r) => s + (Number(r.completed_rides) || 0), 0);
  const employeesCompletedAll = daySchedules.filter((r) => r.all_completed).length;
  const employeesDelayed = daySchedules.filter((r) => r.completion_status === 'DELAYED' || r.completion_status === 'COMPLETED_LATE').length;
  const employeesInProgress = daySchedules.filter((r) => r.completion_status === 'IN_PROGRESS').length;

  // 3) Today's Employee Punch In / Punch Out Status Board (for Tracker Admin visibility)
  const punchValues = [targetDate];
  const punchConds = buildTenantFilter(user, 'e', punchValues);
  punchConds.push(`e.status = 'active'`);
  const { rows: punchRows } = await db.query(
    `SELECT e.id AS employee_id, e.employee_code,
            TRIM(COALESCE(e.first_name, '') || ' ' || COALESCE(e.last_name, '')) AS employee_name,
            b.branch_name, d.name AS department_name,
            a.check_in, a.check_out, a.work_hours, a.status AS attendance_status,
            etc.username AS field_username
     FROM employees e
     LEFT JOIN branches b ON e.branch_id = b.id
     LEFT JOIN departments d ON e.department_id = d.id
     LEFT JOIN attendance a ON a.employee_id = e.id AND a.date = $1
     LEFT JOIN employee_tracker_credentials etc ON etc.employee_id = e.id AND etc.is_active = true
     WHERE ${punchConds.join(' AND ')}
     ORDER BY (a.check_in IS NOT NULL AND a.check_out IS NULL) DESC, (a.check_out IS NOT NULL) DESC, e.employee_code ASC`,
    punchValues
  );

  const todayPunchList = punchRows.map((row) => {
    const sess = activeByEmp.get(String(row.employee_id));
    let punchState = 'NOT_IN';
    if (row.check_in && !row.check_out) punchState = 'PUNCHED_IN';
    else if (row.check_in && row.check_out) punchState = 'PUNCHED_OUT';
    return {
      ...row,
      punch_state: punchState,
      live_tracking: Boolean(sess),
      live_zone_status: sess ? sess.current_zone_status : 'idle',
      last_address: sess?.last_address || null
    };
  });

  const punchedInCount = todayPunchList.filter((r) => r.punch_state === 'PUNCHED_IN').length;
  const punchedOutCount = todayPunchList.filter((r) => r.punch_state === 'PUNCHED_OUT').length;
  const notPunchedInCount = todayPunchList.filter((r) => r.punch_state === 'NOT_IN').length;

  // 4) Pending Route Shortcuts Count
  const scVals = [];
  const scConds = buildTenantFilter(user, 'e', scVals);
  scConds.push(`sc.admin_status = 'pending'`);
  const scCountRes = await db.query(
    `SELECT COUNT(*)::int AS cnt
     FROM work_area_shortcuts sc
     JOIN employees e ON sc.employee_id = e.id
     WHERE ${scConds.join(' AND ')}`,
    scVals
  );
  const pendingShortcutsCount = scCountRes.rows[0]?.cnt || 0;

  return {
    date: targetDate,
    isToday: targetDate === today,
    currentISTMinutes: nowMinutes,
    kpis: {
      activeTrackingCount: liveData.summary.activeTrackingCount,
      insideCount: liveData.summary.insideCount,
      outsideCount: liveData.summary.outsideCount,
      deviceAlertCount: liveData.summary.deviceAlertCount,
      totalAreasCount: areaCounts.length,
      totalAssignedRoutes: allRoutes.length,
      totalSchedulesCount: daySchedules.length,
      totalRidesTarget,
      totalRidesCompleted,
      employeesCompletedAll,
      employeesInProgress,
      employeesDelayed,
      totalEmployeesCount: todayPunchList.length,
      punchedInCount,
      punchedOutCount,
      notPunchedInCount,
      pendingShortcutsCount
    },
    areaCounts,
    rideBoard,
    todayPunchList,
    supervisors: liveData.supervisors,
    activeSessions: liveData.activeSessions
  };
};

// ============================================================================
// TRACKER REPORTS: RIDES & ROUTE TIME REPORT
// ============================================================================

exports.getRidesReport = async (user, query = {}) => {
  await ensureWorkAreaTrackingSchema();
  const schedules = await exports.listRideSchedules(user, {
    startDate: query.startDate,
    endDate: query.endDate,
    employeeId: query.employeeId,
    routeName: query.routeName
  });

  let filtered = schedules;
  if (query.completionStatus && query.completionStatus !== 'all') {
    const st = String(query.completionStatus).toUpperCase();
    if (st === 'ALL_COMPLETED') {
      filtered = schedules.filter((r) => r.all_completed);
    } else if (st === 'INCOMPLETE') {
      filtered = schedules.filter((r) => !r.all_completed);
    } else {
      filtered = schedules.filter((r) => r.completion_status === st);
    }
  }

  const totalSchedules = filtered.length;
  const totalTargetRides = filtered.reduce((s, r) => s + (Number(r.target_rides) || 0), 0);
  const totalCompletedRides = filtered.reduce((s, r) => s + (Number(r.completed_rides) || 0), 0);
  const allCompletedCount = filtered.filter((r) => r.all_completed).length;
  const delayedCount = filtered.filter((r) => r.completion_status === 'DELAYED' || r.completion_status === 'COMPLETED_LATE').length;
  const totalRouteMinutes = filtered.reduce((s, r) => s + (Number(r.total_route_minutes) || 0), 0);

  return {
    summary: {
      totalSchedules,
      totalTargetRides,
      totalCompletedRides,
      allCompletedCount,
      delayedCount,
      totalRouteMinutes
    },
    records: filtered
  };
};

// ============================================================================
// TRACKER ADMIN LOGIN ACCOUNTS MANAGEMENT (COMPANY-SCOPED SEPARATE LOGINS)
// ============================================================================

exports.listCompanyBranches = async (user, query = {}) => {
  await ensureWorkAreaTrackingSchema();
  const role = normalizeRole(user.role);
  const targetCompId = isSuperAdmin(role) && query.companyId
    ? query.companyId
    : (user.assigned_company_id || user.company_id);

  if (!targetCompId) return [];

  const { rows } = await db.query(
    `SELECT id, branch_name, company_id
     FROM branches
     WHERE company_id = $1 AND deleted_at IS NULL
     ORDER BY branch_name ASC`,
    [targetCompId]
  );
  return rows;
};

exports.listTrackerAdmins = async (user, query = {}) => {
  await ensureWorkAreaTrackingSchema();
  const role = normalizeRole(user.role);
  const values = [];
  const conds = [
    `UPPER(REPLACE(r.name, ' ', '_')) IN ('TRACKER_ADMIN', 'TRACKING_ADMIN')`,
    `u.deleted_at IS NULL`
  ];

  if (isSuperAdmin(role)) {
    if (query.companyId) {
      values.push(query.companyId);
      conds.push(`u.company_id = $${values.length}`);
    }
  } else {
    const compId = user.assigned_company_id || user.company_id;
    if (compId) {
      values.push(compId);
      conds.push(`u.company_id = $${values.length}`);
    } else {
      conds.push('1 = 0');
    }
  }

  const { rows } = await db.query(
    `SELECT u.id, u.email, u.first_name, u.last_name, u.is_active, u.company_id, u.branch_id, u.created_at,
            r.name AS role_name,
            c.name AS company_name,
            b.branch_name
     FROM users u
     JOIN roles r ON u.role_id = r.id
     LEFT JOIN companies c ON u.company_id = c.id
     LEFT JOIN branches b ON u.branch_id = b.id
     WHERE ${conds.join(' AND ')}
     ORDER BY u.created_at DESC`,
    values
  );
  return rows;
};

exports.createTrackerAdmin = async (user, data) => {
  await ensureWorkAreaTrackingSchema();
  const role = normalizeRole(user.role);
  const { firstName, lastName = '', email, password, companyId, branchId } = data;
  if (!firstName || !email || !password) {
    throw new AppError('First Name, Email, and Password are required.', 400);
  }
  if (String(password).length < 8) {
    throw new AppError('Password must be at least 8 characters long.', 400);
  }

  // Super Admin can specify ANY companyId; Tracker Admin / Company Admin are strictly locked to their own assigned company!
  const targetCompanyId = isSuperAdmin(role)
    ? (companyId || user.company_id || null)
    : (user.assigned_company_id || user.company_id || null);

  if (!targetCompanyId) {
    throw new AppError('A valid Company must be assigned to every Tracker Admin account.', 400);
  }

  // Validate branch belongs to targetCompanyId if provided
  let targetBranchId = branchId || null;
  if (isTrackerAdmin(role) && user.assigned_branch_id) {
    // A branch-scoped Tracker Admin can only create accounts within their own branch
    targetBranchId = user.assigned_branch_id;
  }
  if (targetBranchId) {
    const bCheck = await db.query(
      'SELECT id FROM branches WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL',
      [targetBranchId, targetCompanyId]
    );
    if (bCheck.rows.length === 0) {
      throw new AppError('Selected branch does not belong to the assigned company.', 400);
    }
  }

  const dup = await db.query('SELECT id FROM users WHERE lower(email) = lower($1) AND deleted_at IS NULL', [email.trim()]);
  if (dup.rows.length > 0) {
    throw new AppError('A user account with this email already exists.', 409);
  }

  const roleRes = await db.query(
    `SELECT id FROM roles WHERE UPPER(REPLACE(name, ' ', '_')) = 'TRACKER_ADMIN' LIMIT 1`
  );
  if (roleRes.rows.length === 0) {
    throw new AppError('Tracker Admin role not initialized.', 500);
  }

  const hash = await bcrypt.hash(String(password), 12);
  const { rows } = await db.query(
    `INSERT INTO users (role_id, email, password_hash, first_name, last_name, company_id, branch_id, is_active)
     VALUES ($1, $2, $3, $4, $5, $6, $7, true)
     RETURNING id, email, first_name, last_name, is_active, company_id, branch_id, created_at`,
    [
      roleRes.rows[0].id,
      email.trim().toLowerCase(),
      hash,
      String(firstName).trim(),
      String(lastName || '').trim(),
      targetCompanyId,
      targetBranchId
    ]
  );
  return rows[0];
};

exports.toggleTrackerAdminStatus = async (user, targetUserId, isActive) => {
  await ensureWorkAreaTrackingSchema();
  const role = normalizeRole(user.role);
  if (String(user.id) === String(targetUserId) && !isActive) {
    throw new AppError('You cannot deactivate your own active Tracker Admin account.', 400);
  }
  const values = [Boolean(isActive), targetUserId];
  let extraCond = '';
  if (!isSuperAdmin(role)) {
    values.push(user.assigned_company_id || user.company_id);
    extraCond = ` AND company_id = $${values.length}`;
  }
  const { rows } = await db.query(
    `UPDATE users SET is_active = $1, updated_at = CURRENT_TIMESTAMP
     WHERE id = $2 AND deleted_at IS NULL${extraCond}
     RETURNING id, email, first_name, last_name, is_active`,
    values
  );
  if (rows.length === 0) {
    throw new AppError('Tracker Admin user not found.', 404);
  }
  return rows[0];
};

exports.resetTrackerAdminPassword = async (user, targetUserId, newPassword) => {
  await ensureWorkAreaTrackingSchema();
  const role = normalizeRole(user.role);
  if (!newPassword || String(newPassword).length < 8) {
    throw new AppError('New password must be at least 8 characters long.', 400);
  }
  const hash = await bcrypt.hash(String(newPassword), 12);
  const values = [hash, targetUserId];
  let extraCond = '';
  if (!isSuperAdmin(role)) {
    values.push(user.assigned_company_id || user.company_id);
    extraCond = ` AND company_id = $${values.length}`;
  }
  const { rowCount } = await db.query(
    `UPDATE users SET password_hash = $1, updated_at = CURRENT_TIMESTAMP
     WHERE id = $2 AND deleted_at IS NULL${extraCond}`,
    values
  );
  if (rowCount === 0) {
    throw new AppError('Tracker Admin user not found.', 404);
  }
  return { id: targetUserId, updated: true };
};

// ============================================================================
// FIELD EMPLOYEE DEDICATED LOGIN (USERNAME & PASSWORD SET BY TRACKER ADMIN)
// ============================================================================

exports.fieldEmployeeLogin = async (username, password, meta = {}) => {
  await ensureWorkAreaTrackingSchema();
  const ident = String(username || '').trim();
  if (!ident || !password) {
    throw new AppError('Username and Password are required.', 400);
  }

  // 1) First check dedicated Tracker-Admin-assigned username in employee_tracker_credentials
  const credRes = await db.query(
    `SELECT etc.*, e.id AS emp_id, e.user_id, e.employee_code, e.first_name, e.last_name,
            e.company_id, e.branch_id, e.status AS emp_status,
            c.name AS company_name, b.branch_name
     FROM employee_tracker_credentials etc
     JOIN employees e ON etc.employee_id = e.id AND e.deleted_at IS NULL
     LEFT JOIN companies c ON e.company_id = c.id
     LEFT JOIN branches b ON e.branch_id = b.id
     WHERE LOWER(etc.username) = LOWER($1)
     LIMIT 1`,
    [ident]
  );

  if (credRes.rows.length > 0) {
    const rec = credRes.rows[0];
    if (!rec.is_active) {
      throw new AppError('Your Field Tracking login has been disabled by Tracker Admin.', 401);
    }
    if (rec.emp_status !== 'active') {
      throw new AppError('Employee profile is inactive.', 401);
    }
    const ok = await bcrypt.compare(String(password), rec.password_hash);
    if (!ok) {
      throw new AppError('Invalid username or password.', 401);
    }

    const sessionId = await checkAndClaimActiveSession(rec.emp_id, meta.deviceId, meta.deviceName);

    await db.query(
      'UPDATE employee_tracker_credentials SET last_login_at = CURRENT_TIMESTAMP WHERE id = $1',
      [rec.id]
    );

    const token = jwt.sign(
      {
        id: rec.user_id || rec.emp_id,
        employeeId: rec.emp_id,
        credId: rec.id,
        fieldTracker: true,
        trackerUsername: rec.username,
        sid: sessionId
      },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '365d' }
    );

    return {
      token,
      user: {
        id: rec.user_id || rec.emp_id,
        employee_id: rec.emp_id,
        employeeCode: rec.employee_code,
        firstName: rec.first_name,
        lastName: rec.last_name,
        email: rec.username,
        trackerUsername: rec.username,
        role: 'EMPLOYEE',
        roleRaw: 'Employee',
        company_id: rec.company_id,
        companyName: rec.company_name || null,
        branch_id: rec.branch_id || null,
        branchName: rec.branch_name || null,
        isFieldTracker: true
      }
    };
  }

  // 2) Fallback: allow login via Employee's main email / password if they have a linked employee profile
  const userRes = await db.query(
    `SELECT u.id, u.email, u.password_hash, u.is_active,
            e.id AS emp_id, e.employee_code, e.first_name, e.last_name, e.company_id, e.branch_id,
            c.name AS company_name, b.branch_name
     FROM users u
     JOIN employees e ON e.user_id = u.id AND e.deleted_at IS NULL AND e.status = 'active'
     LEFT JOIN companies c ON e.company_id = c.id
     LEFT JOIN branches b ON e.branch_id = b.id
     WHERE LOWER(u.email) = LOWER($1) AND u.deleted_at IS NULL
     LIMIT 1`,
    [ident]
  );
  const u = userRes.rows[0];
  if (!u || !u.is_active || !(await bcrypt.compare(String(password), u.password_hash))) {
    throw new AppError('Invalid Field Tracking username or password. Ask your Tracker Admin to set your credentials.', 401);
  }

  const sessionId = await checkAndClaimActiveSession(u.emp_id, meta.deviceId, meta.deviceName);

  const token = jwt.sign(
    { id: u.id, employeeId: u.emp_id, fieldTracker: true, sid: sessionId },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '365d' }
  );

  return {
    token,
    user: {
      id: u.id,
      employee_id: u.emp_id,
      employeeCode: u.employee_code,
      firstName: u.first_name,
      lastName: u.last_name,
      email: u.email,
      role: 'EMPLOYEE',
      roleRaw: 'Employee',
      company_id: u.company_id,
      companyName: u.company_name || null,
      branch_id: u.branch_id || null,
      branchName: u.branch_name || null,
      isFieldTracker: true
    }
  };
};

/**
 * Resolves an active field employee by tracking username, employee code, phone, or email.
 */
async function findFieldEmployeeByIdentifier(rawIdentifier) {
  const ident = String(rawIdentifier || '').trim();
  if (!ident) {
    throw new AppError('Please enter your Mobile Number, Field Username, Employee Code, or Email.', 400);
  }
  const digitsOnly = ident.replace(/\D/g, '');
  const phoneLast10 = digitsOnly.length >= 10 ? digitsOnly.slice(-10) : null;

  const { rows } = await db.query(
    `SELECT e.id AS emp_id, e.user_id, e.employee_code, e.first_name, e.last_name,
            e.company_id, e.branch_id, e.status AS emp_status, e.contact_number,
            c.name AS company_name, b.branch_name,
            u.email AS user_email, u.is_active AS user_active,
            etc.id AS cred_id, etc.username AS tracker_username, etc.is_active AS cred_active
     FROM employees e
     LEFT JOIN companies c ON e.company_id = c.id
     LEFT JOIN branches b ON e.branch_id = b.id
     LEFT JOIN users u ON e.user_id = u.id AND u.deleted_at IS NULL
     LEFT JOIN employee_tracker_credentials etc ON etc.employee_id = e.id
     WHERE e.deleted_at IS NULL
       AND (
         LOWER(etc.username) = LOWER($1)
         OR LOWER(e.employee_code) = LOWER($1)
         OR LOWER(u.email) = LOWER($1)
         OR ($2::text IS NOT NULL AND RIGHT(REGEXP_REPLACE(COALESCE(e.contact_number, ''), '[^0-9]', '', 'g'), 10) = $2)
       )
     LIMIT 1`,
    [ident, phoneLast10]
  );

  if (rows.length === 0) {
    throw new AppError('No active field employee found for this Mobile Number, Username, or Email.', 404);
  }

  const emp = rows[0];
  if (emp.emp_status !== 'active') {
    throw new AppError('Employee profile is inactive.', 401);
  }
  if (emp.cred_id && emp.cred_active === false) {
    throw new AppError('Your Field Tracking login has been disabled by Tracker Admin.', 401);
  }
  return { emp, ident };
}

exports.requestFieldLoginOtp = async (rawIdentifier) => {
  await ensureWorkAreaTrackingSchema();
  const { emp, ident } = await findFieldEmployeeByIdentifier(rawIdentifier);

  // Invalidate any previous unused OTPs for this employee
  await db.query(
    `UPDATE employee_tracker_otps SET is_used = true WHERE employee_id = $1 AND is_used = false`,
    [emp.emp_id]
  );

  const otp = String(crypto.randomInt(100000, 999999));
  const otpHash = await bcrypt.hash(otp, 10);
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

  await db.query(
    `INSERT INTO employee_tracker_otps (employee_id, identifier, otp_hash, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [emp.emp_id, ident, otpHash, expiresAt]
  );

  const empName = `${emp.first_name || ''} ${emp.last_name || ''}`.trim() || emp.employee_code;
  console.log(`\n[FieldTracker OTP] Employee: ${empName} (${emp.employee_code}) | Identifier: ${ident} | OTP: ${otp} (valid 5m)\n`);

  let smsSent = false;
  const phoneDigits = String(emp.contact_number || ident).replace(/\D/g, '');
  const mobile10 = phoneDigits.length >= 10 ? phoneDigits.slice(-10) : null;

  const sigmaEnabled = String(process.env.SMS_SIGMA_ENABLED || '').toLowerCase() === 'true'
    || (String(process.env.ISPFLOW_SMS_ENABLED || '').toLowerCase() === 'true'
      && String(process.env.ISPFLOW_SMS_PROVIDER || '').toLowerCase() === 'sigma');

  if (sigmaEnabled && mobile10) {
    const sigmaBaseUrl = process.env.SMS_SIGMA_BASE_URL || 'https://smssigma.com/API/WebSMS/Http/v1.0a/index.php';
    const sigmaUser = process.env.SMS_SIGMA_USER;
    const sigmaPass = process.env.SMS_SIGMA_PASS;
    const sigmaSender = process.env.SMS_SIGMA_SENDER || process.env.ISPFLOW_SMS_SENDER_ID || 'TBSYS';
    const sigmaRouteId = process.env.SMS_SIGMA_ROUTE_ID || '7';
    const sigmaTemplateId = process.env.SMS_SIGMA_TEMPLATE_ID || process.env.ISPFLOW_SMS_TEMPLATE_ID;
    const sigmaPeId = process.env.SMS_SIGMA_PE_ID || process.env.ISPFLOW_SMS_PE_ID;

    const rawTemplate = process.env.ISPFLOW_SMS_OTP_MESSAGE
      || '{#num#} is your login OTP. Valid for {#num#} mins. Please do not share the OTP with anyone. -TECHNOBUZZ SYSTEMS';
    let msgText = rawTemplate
      .replace('{{otp}}', otp)
      .replace('{{validity}}', '5');
    // Replace sequential {#num#} or {#var#} placeholders: 1st = otp, 2nd = validity (5)
    let placeholderIdx = 0;
    msgText = msgText.replace(/\{#(?:num|var)#\}/gi, () => {
      placeholderIdx += 1;
      return placeholderIdx === 1 ? otp : '5';
    });

    if (sigmaUser && sigmaPass) {
      try {
        const params = new URLSearchParams({
          username: sigmaUser,
          password: sigmaPass,
          sender: sigmaSender,
          to: `91${mobile10}`,
          message: msgText,
          reqid: '1',
          format: 'json',
          route_id: sigmaRouteId,
          ...(sigmaTemplateId ? { Template_ID: sigmaTemplateId } : {}),
          ...(sigmaPeId ? { PE_ID: sigmaPeId } : {}),
        });
        const smsResp = await fetch(`${sigmaBaseUrl}?${params.toString()}`, { method: 'GET' });
        const smsText = await smsResp.text();
        let smsJson = {};
        try { smsJson = JSON.parse(smsText); } catch { smsJson = { raw: smsText }; }
        const hasError = !smsResp.ok
          || Boolean(smsJson?.error)
          || smsJson?.status === 'error'
          || smsJson?.type === 'error'
          || /error|invalid|failed/i.test(String(smsJson?.message || smsJson?.raw || ''));
        if (!hasError) {
          smsSent = true;
          console.log(`[FieldTracker OTP] SMS Sigma sent to 91${mobile10}:`, smsJson);
        } else {
          console.warn('[FieldTracker OTP] SMS Sigma failed:', smsJson);
        }
      } catch (smsErr) {
        console.warn('[FieldTracker OTP] SMS Sigma request error:', smsErr.message);
      }
    }
  } else {
    const msg91Key = process.env.MSG91_AUTH_KEY;
    const msg91Template = process.env.MSG91_TEMPLATE_ID;
    const msg91Sender = process.env.MSG91_SENDER_ID || 'TBSYS';

    if (msg91Key && msg91Template && mobile10) {
      try {
        const msg91Url = `https://control.msg91.com/api/v5/otp?template_id=${encodeURIComponent(msg91Template)}&mobile=91${mobile10}&authkey=${encodeURIComponent(msg91Key)}&otp=${encodeURIComponent(otp)}&sender=${encodeURIComponent(msg91Sender)}`;
        const smsResp = await fetch(msg91Url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' }
        });
        const smsJson = await smsResp.json().catch(() => ({}));
        if (smsResp.ok && smsJson.type !== 'error') {
          smsSent = true;
          console.log(`[FieldTracker OTP] MSG91 SMS sent to 91${mobile10}`);
        } else {
          console.warn('[FieldTracker OTP] MSG91 SMS failed:', smsJson);
        }
      } catch (smsErr) {
        console.warn('[FieldTracker OTP] MSG91 request error:', smsErr.message);
      }
    }
  }

  const isProd = process.env.NODE_ENV === 'production';
  return {
    identifier: ident,
    employeeName: empName,
    employeeCode: emp.employee_code,
    smsSent,
    expiresInSeconds: 300,
    message: smsSent
      ? 'OTP sent to your registered mobile number via SMS. Valid for 5 minutes.'
      : isProd
        ? 'OTP generated. Valid for 5 minutes.'
        : `OTP generated for local testing (valid 5 mins): ${otp}`,
    ...(isProd ? {} : { devOtp: otp })
  };
};

exports.verifyFieldLoginOtp = async (rawIdentifier, rawOtp, meta = {}) => {
  await ensureWorkAreaTrackingSchema();
  const otp = String(rawOtp || '').trim();
  if (!/^\d{6}$/.test(otp)) {
    throw new AppError('Please enter a valid 6-digit OTP.', 400);
  }

  const { emp } = await findFieldEmployeeByIdentifier(rawIdentifier);

  const { rows: otpRows } = await db.query(
    `SELECT * FROM employee_tracker_otps
     WHERE employee_id = $1 AND is_used = false
     ORDER BY created_at DESC
     LIMIT 1`,
    [emp.emp_id]
  );

  if (otpRows.length === 0) {
    throw new AppError('No active OTP found. Please request a new OTP.', 400);
  }

  const record = otpRows[0];
  if (new Date(record.expires_at).getTime() < Date.now()) {
    await db.query('UPDATE employee_tracker_otps SET is_used = true WHERE id = $1', [record.id]);
    throw new AppError('OTP has expired. Please request a new OTP.', 400);
  }

  if (record.attempts >= 5) {
    await db.query('UPDATE employee_tracker_otps SET is_used = true WHERE id = $1', [record.id]);
    throw new AppError('Too many invalid OTP attempts. Please request a new OTP.', 429);
  }

  const match = await bcrypt.compare(otp, record.otp_hash);
  if (!match) {
    await db.query('UPDATE employee_tracker_otps SET attempts = attempts + 1 WHERE id = $1', [record.id]);
    throw new AppError('Invalid OTP. Please check and try again.', 401);
  }

  await db.query('UPDATE employee_tracker_otps SET is_used = true WHERE id = $1', [record.id]);

  const sessionId = await checkAndClaimActiveSession(emp.emp_id, meta.deviceId, meta.deviceName);

  if (emp.cred_id) {
    await db.query(
      'UPDATE employee_tracker_credentials SET last_login_at = CURRENT_TIMESTAMP WHERE id = $1',
      [emp.cred_id]
    );
  }

  const token = jwt.sign(
    {
      id: emp.user_id || emp.emp_id,
      employeeId: emp.emp_id,
      credId: emp.cred_id || undefined,
      fieldTracker: true,
      trackerUsername: emp.tracker_username || emp.employee_code,
      sid: sessionId
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '365d' }
  );

  return {
    token,
    user: {
      id: emp.user_id || emp.emp_id,
      employee_id: emp.emp_id,
      employeeCode: emp.employee_code,
      firstName: emp.first_name,
      lastName: emp.last_name,
      email: emp.tracker_username || emp.user_email || `${emp.employee_code}@field.local`,
      trackerUsername: emp.tracker_username || emp.employee_code,
      role: 'EMPLOYEE',
      roleRaw: 'Employee',
      company_id: emp.company_id,
      companyName: emp.company_name || null,
      branch_id: emp.branch_id || null,
      branchName: emp.branch_name || null,
      isFieldTracker: true
    }
  };
};

exports.verifyFirebaseFieldLogin = async (idToken, meta = {}) => {
  await ensureWorkAreaTrackingSchema();
  const tokenStr = String(idToken || '').trim();
  if (!tokenStr) {
    throw new AppError('Firebase ID token is required.', 400);
  }

  const apiKey = process.env.FIREBASE_API_KEY || 'AIzaSyABK5-K-aMdQlJSO9yNi5QvfODeFMaNZYQ';
  const resp = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken: tokenStr })
  });

  const payload = await resp.json().catch(() => ({}));
  if (!resp.ok || !Array.isArray(payload.users) || payload.users.length === 0) {
    throw new AppError('Invalid or expired Firebase Phone OTP session. Please try again.', 401);
  }

  const fbUser = payload.users[0];
  const phoneNumber = fbUser.phoneNumber;
  if (!phoneNumber) {
    throw new AppError('Verified Firebase account does not contain a phone number.', 400);
  }

  const { emp } = await findFieldEmployeeByIdentifier(phoneNumber);

  const sessionId = await checkAndClaimActiveSession(emp.emp_id, meta.deviceId, meta.deviceName);

  if (emp.cred_id) {
    await db.query(
      'UPDATE employee_tracker_credentials SET last_login_at = CURRENT_TIMESTAMP WHERE id = $1',
      [emp.cred_id]
    );
  }

  const token = jwt.sign(
    {
      id: emp.user_id || emp.emp_id,
      employeeId: emp.emp_id,
      credId: emp.cred_id || undefined,
      fieldTracker: true,
      trackerUsername: emp.tracker_username || emp.employee_code,
      sid: sessionId
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '365d' }
  );

  return {
    token,
    user: {
      id: emp.user_id || emp.emp_id,
      employee_id: emp.emp_id,
      employeeCode: emp.employee_code,
      firstName: emp.first_name,
      lastName: emp.last_name,
      email: emp.tracker_username || emp.user_email || `${emp.employee_code}@field.local`,
      trackerUsername: emp.tracker_username || emp.employee_code,
      role: 'EMPLOYEE',
      roleRaw: 'Employee',
      company_id: emp.company_id,
      companyName: emp.company_name || null,
      branch_id: emp.branch_id || null,
      branchName: emp.branch_name || null,
      isFieldTracker: true
    }
  };
};

// ============================================================================
// FIELD EMPLOYEE: ONE-TAP PUNCH IN + AUTO-START TRACKING & STOP + PUNCH OUT
// ============================================================================

// Evaluate the same assigned route geometry for every field attendance camera.
async function fieldAttendanceLocation(emp, latitude, longitude) {
  const { rows } = await db.query(
    'SELECT * FROM employee_work_areas WHERE employee_id = $1 AND is_active = true ORDER BY created_at ASC', [emp.id]);
  if (!rows.length) return { assigned: false };
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 ||
      Math.abs(longitude) > 180 || (latitude === 0 && longitude === 0)) {
    throw new AppError('Turn on GPS at your work location.', 400);
  }
  const routes = await expandRoutesWithInsideSubRoutes(rows, emp.company_id);
  const result = evaluateRoutesForPoint(routes, latitude, longitude);
  if (result.isOutside) {
    const error = new AppError('Go to your assigned work location. Distance ' + Math.round(result.distanceM) + ' m.', 403);
    error.location = result;
    throw error;
  }
  return { assigned: true };
}
exports.fieldAttendanceLocation = fieldAttendanceLocation;

async function verifyFieldScan(emp, data, purpose, userId) {
  const photoData = data.facePhoto || data.photoDataUrl;
  try {
    return await liveScan.field(db, emp.id, purpose, data.proof, photoData);
  } catch (error) {
    await logFaceAttempt({
      companyId: emp.company_id, branchId: emp.branch_id, employeeId: emp.id,
      attemptType: purpose === 'login' ? 'face_login' : 'self_punch_' + purpose,
      status: error.statusCode === 403 ? 'mismatch' : 'blocked',
      livenessVerified: false, reason: error.message, markedBy: userId,
      deviceId: data.deviceId, deviceName: data.deviceName
    });
    throw error;
  }
}

async function requireApprovedPhone(employeeId, deviceId) {
  const { rows } = await db.query(
    'SELECT approval_status, device_id FROM employee_registered_devices WHERE employee_id = $1', [employeeId]);
  if (!deviceId || rows[0]?.approval_status !== 'approved' || rows[0].device_id !== deviceId) {
    throw new AppError('Use your approved phone or request phone approval.', 403);
  }
}

exports.punchInAndStartTracking = (user, data, io) => punchIn(user, data, io);

// Only the internal face-login path can supply a completed comparison.
async function punchIn(user, data, io, loginMatch) {
  await ensureWorkAreaTrackingSchema();
  const emp = await getEmployeeProfile(user);

  // Hard production gate: Admin must approve employee, phone & face enrollment before self check-in
  const empApprRes = await db.query(`SELECT approval_status, created_by FROM employees WHERE id = $1 AND status = 'active' LIMIT 1`, [emp.id]);
  const empMeta = empApprRes.rows[0] || {};
  const photoData = data?.facePhoto || data?.photoDataUrl || null;
  const latNum = data?.latitude != null ? Number(data.latitude) : null;
  const lngNum = data?.longitude != null ? Number(data.longitude) : null;
  const addrText = data?.address || (latNum != null && lngNum != null ? `${latNum.toFixed(5)}, ${lngNum.toFixed(5)}` : null);
  const devId = data?.deviceId || data?.deviceFingerprint || null;
  const devName = data?.deviceName || null;

  if (empMeta.approval_status !== 'approved') {
    const reason = `Check-in blocked: employee account is "${empMeta.approval_status}". Waiting for Admin approval.`;
    await logFaceAttempt({
      companyId: emp.company_id, branchId: emp.branch_id, employeeId: emp.id, supervisorUserId: empMeta.created_by,
      attemptType: 'self_punch_in', status: 'blocked', livenessVerified: false,
      photoData, latitude: latNum, longitude: lngNum, address: addrText, deviceId: devId, deviceName: devName, reason, markedBy: user.id
    });
    throw new AppError(reason, 403);
  }
  await requireApprovedPhone(emp.id, devId);
  const match = loginMatch || await verifyFieldScan(emp, data, 'in', user.id);
  const { confidence: faceMatchConfidence, distance: faceMatchDistance } = match;
  const today = getISTToday();
  const nowTime = moment().tz(TZ).format('HH:mm:ss');

  let location;
  try {
    location = await fieldAttendanceLocation(emp, latNum, lngNum);
  } catch (err) {
    if (!(err instanceof AppError)) throw err;
    await logFaceAttempt({
      companyId: emp.company_id, branchId: emp.branch_id, employeeId: emp.id, supervisorUserId: empMeta.created_by,
      attemptType: 'self_punch_in', status: err.location ? 'outside_route' : 'no_gps',
      matchConfidence: faceMatchConfidence, distance: faceMatchDistance, livenessVerified: true, photoData,
      latitude: latNum, longitude: lngNum, deviceId: devId, deviceName: devName, reason: err.message, markedBy: user.id
    });
    return { blocked: true, warningCode: err.location ? 'OUTSIDE_ROUTE' : 'NO_GPS', warningMessage: err.message,
      distanceM: err.location?.distanceM, allowedRadiusM: err.location?.allowedRadiusM,
      nearestRouteName: err.location?.nearestRoute?.route_name, justPunchedIn: false, trackingStarted: false };
  }

  // 1) Mark Attendance Punch In (if not already punched in today) + store Face Photo & GPS
  let attRecord = null;
  let justPunchedIn = false;
  const existingAtt = await db.query(
    'SELECT * FROM attendance WHERE employee_id = $1 AND date = $2 LIMIT 1',
    [emp.id, today]
  );

  if (existingAtt.rows[0]?.check_out) throw new AppError('Shift already finished today.', 409);
  if (existingAtt.rows.length === 0) {
    const ins = await db.query(
      `INSERT INTO attendance
         (employee_id, branch_id, date, status, check_in, punch_method, verification_source,
          check_in_photo, check_in_lat, check_in_lng, check_in_address, created_by)
       VALUES ($1, $2, $3, 'present', $4, 'face_self', 'face_self', $5, $6, $7, $8, $9)
       ON CONFLICT (employee_id, date) DO NOTHING
       RETURNING *`,
      [emp.id, emp.branch_id, today, nowTime, photoData, latNum, lngNum, addrText, user.id]
    );
    attRecord = ins.rows[0];
    if (!attRecord) throw new AppError('Attendance already recorded. Refresh your shift.', 409);
    justPunchedIn = true;
  } else {
    const upd = await db.query(
      `UPDATE attendance
       SET check_in_photo = COALESCE(check_in_photo, $2),
           check_in_lat = COALESCE(check_in_lat, $3),
           check_in_lng = COALESCE(check_in_lng, $4),
           check_in_address = COALESCE(check_in_address, $5)
       WHERE id = $1 AND check_out IS NULL AND check_in IS NOT NULL
       RETURNING *`,
      [existingAtt.rows[0].id, photoData, latNum, lngNum, addrText]
    );
    attRecord = upd.rows[0];
    if (!attRecord) throw new AppError('Ask your supervisor to review this shift.', 409);
  }

  // Always log successful face punch-in attempt
  await logFaceAttempt({
    companyId: emp.company_id,
    branchId: emp.branch_id,
    employeeId: emp.id,
    supervisorUserId: empMeta.created_by,
    attemptType: loginMatch ? 'face_login' : 'self_punch_in',
    status: 'success',
    matchConfidence: faceMatchConfidence,
    distance: faceMatchDistance,
    livenessVerified: true,
    photoData,
    latitude: latNum,
    longitude: lngNum,
    address: addrText,
    deviceId: devId,
    deviceName: devName,
    reason: justPunchedIn ? 'Face verified, punched in & work started' : 'Face verified & live tracking resumed',
    markedBy: user.id
  });

  // 2) Immediately start Live Work Area Tracking (if employee has assigned routes and not already tracking)
  let trackingResult = null;
  let trackingNote = null;
  if (location.assigned) {
    // Auto-close any stale active session from a PREVIOUS day so today always starts a clean session!
    await db.query(
      `UPDATE work_area_tracking_sessions
       SET status = 'stopped', stopped_at = COALESCE(stopped_at, last_ping_at, NOW()), updated_at = NOW()
       WHERE employee_id = $1 AND status = 'active' AND tracking_date < $2::date`,
      [emp.id, today]
    );
    const activeSessCheck = await db.query(
      `SELECT id FROM work_area_tracking_sessions WHERE employee_id = $1 AND status = 'active' AND tracking_date = $2::date LIMIT 1`,
      [emp.id, today]
    );
    if (activeSessCheck.rows.length === 0) {
      trackingResult = await exports.startTracking(
        user,
        {
          ...data,
          workAreaId: data.workAreaId || 'ALL'
        },
        io
      );
      if (photoData && trackingResult?.session?.id) {
        await db.query(
          `UPDATE work_area_tracking_sessions SET face_punch_in_photo = COALESCE(face_punch_in_photo, $2) WHERE id = $1`,
          [trackingResult.session.id, photoData]
        ).catch(() => {});
      }
    } else {
      trackingNote = 'Live tracking session was already active.';
    }
  } else {
    trackingNote = 'Punched In! Note: No route assigned yet — ask your Tracker Admin to assign a route.';
  }

  return {
    justPunchedIn,
    attendance: {
      hasPunchedIn: true,
      hasPunchedOut: Boolean(attRecord?.check_out),
      checkIn: attRecord?.check_in || nowTime,
      checkOut: attRecord?.check_out || null,
      status: attRecord?.status || 'present'
    },
    trackingStarted: Boolean(trackingResult),
    trackingResult,
    trackingNote
  };
};

exports.getHistoryTrail = async (user, { employeeId, date } = {}) => {
  await ensureWorkAreaTrackingSchema();
  if (!employeeId) throw new AppError('employeeId is required.', 400);
  const targetDate = date || getISTToday();

  const [empRes, attRes, sessRes, routesRes, logsRes, exitsRes] = await Promise.all([
    db.query(
      `SELECT e.id, e.employee_code,
              TRIM(COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,'')) AS employee_name,
              e.contact_number, b.branch_name,
              TRIM(COALESCE(sup.first_name,'') || ' ' || COALESCE(sup.last_name,'')) AS supervisor_name,
              (SELECT f.captures->0->>'photoData' FROM face_enrollment_requests f WHERE f.employee_id = e.id AND f.status = 'approved' ORDER BY f.reviewed_at DESC NULLS LAST, f.created_at DESC LIMIT 1) AS registered_face_photo
       FROM employees e
       LEFT JOIN branches b ON e.branch_id = b.id
       LEFT JOIN users sup ON e.created_by = sup.id
       WHERE e.id = $1 AND e.deleted_at IS NULL LIMIT 1`,
      [employeeId]
    ),
    db.query(
      `SELECT * FROM attendance WHERE employee_id = $1 AND date = $2::date AND deleted_at IS NULL LIMIT 1`,
      [employeeId, targetDate]
    ),
    db.query(
      `SELECT * FROM work_area_tracking_sessions WHERE employee_id = $1 AND tracking_date = $2::date ORDER BY started_at ASC`,
      [employeeId, targetDate]
    ),
    db.query(
      `SELECT id, route_name, latitude, longitude, radius_m, route_type, route_color, path_points, waypoints
       FROM employee_work_areas WHERE employee_id = $1 AND is_active = true ORDER BY created_at ASC`,
      [employeeId]
    ),
    db.query(
      `SELECT latitude, longitude, is_outside, distance_from_area_m, address, accuracy, recorded_at
       FROM employee_location_logs
       WHERE employee_id = $1 AND (recorded_at AT TIME ZONE 'Asia/Kolkata')::date = $2::date
       ORDER BY recorded_at ASC
       LIMIT 1000`,
      [employeeId, targetDate]
    ),
    db.query(
      `SELECT * FROM work_area_exits
       WHERE employee_id = $1 AND exit_date = $2::date
       ORDER BY exit_time ASC`,
      [employeeId, targetDate]
    ),
  ]);

  if (!empRes.rows[0]) throw new AppError('Employee not found.', 404);
  const trail = logsRes.rows.map((p) => ({
    latitude: Number(p.latitude),
    longitude: Number(p.longitude),
    is_outside: Boolean(p.is_outside),
    distance_from_area_m: Number(p.distance_from_area_m || 0),
    address: p.address,
    accuracy: p.accuracy != null ? Number(p.accuracy) : null,
    recorded_at: p.recorded_at
  }));

  let walkedM = 0;
  let outsidePts = 0;
  for (let i = 0; i < trail.length; i++) {
    if (trail[i].is_outside) outsidePts++;
    if (i > 0) {
      const step = haversineDistanceMeters(trail[i - 1].latitude, trail[i - 1].longitude, trail[i].latitude, trail[i].longitude);
      if (step >= 2 && step <= 5000) walkedM += step;
    }
  }

  return {
    date: targetDate,
    employee: empRes.rows[0],
    attendance: attRes.rows[0] || null,
    sessions: sessRes.rows,
    routes: routesRes.rows.map((r) => ({
      ...r,
      latitude: Number(r.latitude),
      longitude: Number(r.longitude),
      radius_m: Number(r.radius_m || 250),
      path_points: parsePathPoints(r.path_points),
      waypoints: parseWaypoints(r.waypoints)
    })),
    trail,
    total_walked_m: Math.round(walkedM),
    outside_points_count: outsidePts,
    exits: exitsRes.rows
  };
};

exports.stopTrackingAndPunchOut = async (user, data, io) => {
  await ensureWorkAreaTrackingSchema();
  const emp = await getEmployeeProfile(user);
  const today = getISTToday();
  const nowTime = moment().tz(TZ).format('HH:mm:ss');

  const photoData = data?.facePhoto || data?.photoDataUrl || null;
  const latNum = data?.latitude != null ? Number(data.latitude) : null;
  const lngNum = data?.longitude != null ? Number(data.longitude) : null;
  const addrText = data?.address || (latNum != null && lngNum != null ? `${latNum.toFixed(5)}, ${lngNum.toFixed(5)}` : null);
  const devId = data?.deviceId || null;
  const devName = data?.deviceName || null;

  const { rows: [empMeta] } = await db.query("SELECT approval_status, created_by FROM employees WHERE id = $1 AND status = 'active'", [emp.id]);
  if (empMeta?.approval_status !== 'approved') throw new AppError('Employee approval required.', 403);
  await requireApprovedPhone(emp.id, devId);
  const { confidence: matchConfidence, distance: matchDistance } = await verifyFieldScan(emp, data, 'out', user.id);

  await fieldAttendanceLocation(emp, latNum, lngNum);
  const existingAtt = await db.query(
    'SELECT * FROM attendance WHERE employee_id = $1 AND date = $2 LIMIT 1',
    [emp.id, today]
  );

  if (!existingAtt.rows[0]?.check_in || existingAtt.rows[0].check_out) {
    throw new AppError('No open shift to finish.', 409);
  }
  const stopResult = await exports.stopTracking(user, data || {});
  const rec = existingAtt.rows[0];
  const checkInMoment = moment.tz(`${today} ${rec.check_in}`, 'YYYY-MM-DD HH:mm:ss', TZ);
  const checkOutMoment = moment.tz(`${today} ${nowTime}`, 'YYYY-MM-DD HH:mm:ss', TZ);
  const duration = moment.duration(checkOutMoment.diff(checkInMoment));
  const workHours = Math.max(0.01, duration.asHours()).toFixed(2);
  const hoursNum = Number(workHours);
  let newStatus = 'present';
  if (hoursNum < 4) newStatus = 'absent';
  else if (hoursNum < 7.5) newStatus = 'half_day';
  const overtimeHours = hoursNum > 8 ? (hoursNum - 8).toFixed(2) : 0;
  const upd = await db.query(
    `UPDATE attendance
     SET check_out = $1, work_hours = $2, overtime_hours = $3, status = $4,
         check_out_photo = COALESCE($7, check_out_photo),
         check_out_lat = COALESCE($8, check_out_lat),
         check_out_lng = COALESCE($9, check_out_lng),
         check_out_address = COALESCE($10, check_out_address),
         is_reviewed = false, updated_by = $5, updated_at = NOW()
     WHERE id = $6 AND check_out IS NULL
     RETURNING *`,
    [nowTime, workHours, overtimeHours, newStatus, user.id, rec.id, photoData, latNum, lngNum, addrText]
  );
  const attRecord = upd.rows[0];
  if (!attRecord) throw new AppError('Shift already finished.', 409);

  await logFaceAttempt({
    companyId: emp.company_id, branchId: emp.branch_id, employeeId: emp.id, supervisorUserId: empMeta.created_by,
    attemptType: 'self_punch_out', status: 'success', matchConfidence, distance: matchDistance,
    livenessVerified: true, photoData, latitude: latNum, longitude: lngNum,
    address: addrText, deviceId: devId, deviceName: devName, reason: 'Face verified & punched out', markedBy: user.id
  });

  return {
    stopResult,
    justPunchedOut: true,
    attendance: attRecord
      ? {
          hasPunchedIn: true,
          hasPunchedOut: Boolean(attRecord.check_out),
          checkIn: attRecord.check_in,
          checkOut: attRecord.check_out,
          workHours: attRecord.work_hours,
          status: attRecord.status
        }
      : null
  };
};

// ============================================================================
// ROUTE SHORTCUTS / ALTERNATE PATH MENTIONS (EMPLOYEE -> TRACKER ADMIN)
// ============================================================================

exports.submitShortcut = async (user, data, io) => {
  await ensureWorkAreaTrackingSchema();
  const emp = await getEmployeeProfile(user);
  const today = getISTToday();

  const shortcutTitle = String(data.shortcutTitle || data.title || '').trim();
  if (!shortcutTitle) {
    throw new AppError('Shortcut title / name is required.', 400);
  }
  const shortcutReason = String(data.shortcutReason || data.reason || 'Shorter / Faster Path').trim();
  const description = data.description ? String(data.description).trim() : null;
  const estimatedTimeSavedMin = Math.max(0, Number(data.estimatedTimeSavedMin || 0) || 0);
  const shortcutPath = parsePathPoints(data.shortcutPath || data.pathPoints || []);

  let workAreaId = data.workAreaId || null;
  let routeName = data.routeName ? String(data.routeName).trim() : null;
  if (workAreaId) {
    const rtRes = await db.query(
      'SELECT id, route_name FROM employee_work_areas WHERE id = $1 AND employee_id = $2 LIMIT 1',
      [workAreaId, emp.id]
    );
    if (rtRes.rows.length > 0) {
      routeName = rtRes.rows[0].route_name;
    } else {
      workAreaId = null;
    }
  }

  const sessRes = await db.query(
    `SELECT id FROM work_area_tracking_sessions WHERE employee_id = $1 AND status = 'active' ORDER BY started_at DESC LIMIT 1`,
    [emp.id]
  );
  const sessionId = sessRes.rows[0]?.id || null;

  let lat = data.latitude != null ? Number(data.latitude) : null;
  let lng = data.longitude != null ? Number(data.longitude) : null;
  if ((!Number.isFinite(lat) || !Number.isFinite(lng)) && shortcutPath.length > 0) {
    lat = shortcutPath[0].lat;
    lng = shortcutPath[0].lng;
  }

  const { rows } = await db.query(
    `INSERT INTO work_area_shortcuts (
       employee_id, company_id, branch_id, session_id, work_area_id, route_name,
       shortcut_date, shortcut_title, shortcut_reason, description, estimated_time_saved_min,
       latitude, longitude, address, shortcut_path, admin_status
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15::jsonb, 'pending')
     RETURNING *`,
    [
      emp.id, emp.company_id, emp.branch_id, sessionId, workAreaId, routeName || 'Assigned Route',
      today, shortcutTitle, shortcutReason, description, estimatedTimeSavedMin,
      Number.isFinite(lat) ? lat : null,
      Number.isFinite(lng) ? lng : null,
      data.address || null,
      JSON.stringify(shortcutPath)
    ]
  );

  const created = rows[0];

  await notifyAdmins(io, emp, {
    alertType: 'ROUTE_SHORTCUT',
    title: `🛣️ Route Shortcut Mentioned: ${emp.full_name} (${emp.employee_code})`,
    message: `${emp.full_name} reported a shortcut "${shortcutTitle}" on ${routeName || 'assigned route'} (${shortcutReason}${estimatedTimeSavedMin ? `, saves ~${estimatedTimeSavedMin}m` : ''}).`,
    relatedId: created.id,
    extraPayload: {
      shortcutId: created.id,
      shortcutTitle,
      shortcutReason,
      routeName: routeName || 'Assigned Route'
    }
  });

  return created;
};

exports.listMyShortcuts = async (user) => {
  await ensureWorkAreaTrackingSchema();
  const emp = await getEmployeeProfile(user);
  const { rows } = await db.query(
    `SELECT * FROM work_area_shortcuts WHERE employee_id = $1 ORDER BY created_at DESC LIMIT 50`,
    [emp.id]
  );
  return rows;
};

exports.listShortcuts = async (user, query = {}) => {
  await ensureWorkAreaTrackingSchema();
  const values = [];
  const conds = buildTenantFilter(user, 'e', values);

  if (query.status && query.status !== 'all') {
    values.push(query.status);
    conds.push(`sc.admin_status = $${values.length}`);
  }
  if (query.employeeId) {
    values.push(query.employeeId);
    conds.push(`sc.employee_id = $${values.length}`);
  }

  const { rows } = await db.query(
    `SELECT sc.*,
            e.employee_code,
            TRIM(COALESCE(e.first_name, '') || ' ' || COALESCE(e.last_name, '')) AS employee_name,
            b.branch_name,
            d.name AS department_name,
            w.latitude AS route_lat, w.longitude AS route_lng, w.radius_m AS route_radius_m,
            w.route_type, w.route_color, w.path_points AS route_path_points
     FROM work_area_shortcuts sc
     JOIN employees e ON sc.employee_id = e.id
     LEFT JOIN branches b ON e.branch_id = b.id
     LEFT JOIN departments d ON e.department_id = d.id
     LEFT JOIN employee_work_areas w ON sc.work_area_id = w.id
     WHERE ${conds.join(' AND ')}
     ORDER BY (sc.admin_status = 'pending') DESC, sc.created_at DESC
     LIMIT 200`,
    values
  );
  return rows.map((r) => ({
    ...r,
    shortcut_path: parsePathPoints(r.shortcut_path),
    route_path_points: parsePathPoints(r.route_path_points)
  }));
};

exports.reviewShortcut = async (user, shortcutId, data) => {
  await ensureWorkAreaTrackingSchema();
  const status = data.adminStatus || data.status;
  if (!['approved', 'rejected', 'pending'].includes(status)) {
    throw new AppError('Invalid status. Use approved, rejected, or pending.', 400);
  }
  const values = [status, data.adminRemarks || null, user.id, shortcutId];
  const tenantVals = [];
  const tenantConds = buildTenantFilter(user, 'e', tenantVals);

  const check = await db.query(
    `SELECT sc.id
     FROM work_area_shortcuts sc
     JOIN employees e ON sc.employee_id = e.id
     WHERE sc.id = $${tenantVals.length + 1} AND ${tenantConds.join(' AND ')}`,
    [...tenantVals, shortcutId]
  );
  if (check.rows.length === 0) {
    throw new AppError('Shortcut record not found in your assigned scope.', 404);
  }

  const { rows } = await db.query(
    `UPDATE work_area_shortcuts
     SET admin_status = $1,
         admin_remarks = COALESCE($2, admin_remarks),
         reviewed_by = $3,
         reviewed_at = CURRENT_TIMESTAMP,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $4
     RETURNING *`,
    values
  );
  return rows[0];
};

// ============================================================================
// TRACKER ADMIN: EMPLOYEE FIELD CREDENTIALS + PUNCH IN/OUT STATUS LIST
// ============================================================================

exports.listEmployeeFieldLogins = async (user, query = {}) => {
  await ensureWorkAreaTrackingSchema();
  const targetDate = query.date || getISTToday();
  const values = [targetDate];
  const conds = buildTenantFilter(user, 'e', values);
  conds.push(`e.status = 'active'`);

  const { rows } = await db.query(
    `SELECT e.id AS employee_id, e.employee_code,
            TRIM(COALESCE(e.first_name, '') || ' ' || COALESCE(e.last_name, '')) AS employee_name,
            b.branch_name, d.name AS department_name,
            u.email AS main_email,
            etc.id AS cred_id, etc.username AS field_username, etc.is_active AS cred_active, etc.last_login_at,
            a.check_in, a.check_out, a.work_hours, a.status AS attendance_status,
            s.id AS active_session_id, s.current_zone_status, s.started_at AS tracking_started_at, s.last_address,
            (SELECT COUNT(*)::int FROM employee_work_areas w WHERE w.employee_id = e.id AND w.is_active = true) AS assigned_routes_count
     FROM employees e
     LEFT JOIN branches b ON e.branch_id = b.id
     LEFT JOIN departments d ON e.department_id = d.id
     LEFT JOIN users u ON e.user_id = u.id
     LEFT JOIN employee_tracker_credentials etc ON etc.employee_id = e.id
     LEFT JOIN attendance a ON a.employee_id = e.id AND a.date = $1
     LEFT JOIN LATERAL (
       SELECT id, current_zone_status, started_at, last_address
       FROM work_area_tracking_sessions
       WHERE employee_id = e.id AND status = 'active'
       ORDER BY started_at DESC
       LIMIT 1
     ) s ON true
     WHERE ${conds.join(' AND ')}
     ORDER BY (a.check_in IS NOT NULL AND a.check_out IS NULL) DESC, e.employee_code ASC`,
    values
  );

  return rows.map((r) => {
    let punch_state = 'NOT_IN';
    if (r.check_in && !r.check_out) punch_state = 'PUNCHED_IN';
    else if (r.check_in && r.check_out) punch_state = 'PUNCHED_OUT';
    return {
      ...r,
      punch_state,
      has_field_login: Boolean(r.cred_id),
      live_tracking: Boolean(r.active_session_id)
    };
  });
};

exports.upsertEmployeeFieldLogin = async (user, employeeId, data) => {
  await ensureWorkAreaTrackingSchema();
  const username = String(data.username || '').trim();
  const password = data.password ? String(data.password) : '';

  if (!username || username.length < 3) {
    throw new AppError('Field tracking username must be at least 3 characters.', 400);
  }

  // Verify employee belongs to Tracker Admin's allowed tenant scope
  const values = [];
  const conds = buildTenantFilter(user, 'e', values);
  values.push(employeeId);
  conds.push(`e.id = $${values.length}`);
  const empRes = await db.query(
    `SELECT e.id, e.company_id, e.branch_id, e.employee_code, e.first_name, e.last_name
     FROM employees e
     WHERE ${conds.join(' AND ')}`,
    values
  );
  if (empRes.rows.length === 0) {
    throw new AppError('Employee not found in your assigned company/branch.', 403);
  }
  const emp = empRes.rows[0];

  // Check duplicate username used by another employee
  const dup = await db.query(
    'SELECT id FROM employee_tracker_credentials WHERE LOWER(username) = LOWER($1) AND employee_id <> $2',
    [username, emp.id]
  );
  if (dup.rows.length > 0) {
    throw new AppError(`Username "${username}" is already assigned to another employee.`, 409);
  }

  const existing = await db.query(
    'SELECT id FROM employee_tracker_credentials WHERE employee_id = $1',
    [emp.id]
  );

  if (existing.rows.length === 0) {
    if (password.length < 6) {
      throw new AppError('Password must be at least 6 characters long.', 400);
    }
    const hash = await bcrypt.hash(password, 12);
    const { rows } = await db.query(
      `INSERT INTO employee_tracker_credentials (employee_id, company_id, branch_id, username, password_hash, is_active, created_by)
       VALUES ($1, $2, $3, $4, $5, true, $6)
       RETURNING id, employee_id, username, is_active, created_at`,
      [emp.id, emp.company_id, emp.branch_id, username, hash, user.id]
    );
    return rows[0];
  } else {
    if (password) {
      if (password.length < 6) {
        throw new AppError('New password must be at least 6 characters long.', 400);
      }
      const hash = await bcrypt.hash(password, 12);
      const { rows } = await db.query(
        `UPDATE employee_tracker_credentials
         SET username = $1, password_hash = $2, is_active = COALESCE($3, is_active), updated_at = CURRENT_TIMESTAMP
         WHERE employee_id = $4
         RETURNING id, employee_id, username, is_active, updated_at`,
        [username, hash, data.isActive !== undefined ? Boolean(data.isActive) : null, emp.id]
      );
      return rows[0];
    } else {
      const { rows } = await db.query(
        `UPDATE employee_tracker_credentials
         SET username = $1, is_active = COALESCE($2, is_active), updated_at = CURRENT_TIMESTAMP
         WHERE employee_id = $3
         RETURNING id, employee_id, username, is_active, updated_at`,
        [username, data.isActive !== undefined ? Boolean(data.isActive) : null, emp.id]
      );
      return rows[0];
    }
  }
};

exports.toggleEmployeeFieldLoginStatus = async (user, employeeId, isActive) => {
  await ensureWorkAreaTrackingSchema();
  const values = [];
  const conds = buildTenantFilter(user, 'e', values);
  values.push(employeeId);
  conds.push(`e.id = $${values.length}`);
  const empCheck = await db.query(`SELECT e.id FROM employees e WHERE ${conds.join(' AND ')}`, values);
  if (empCheck.rows.length === 0) {
    throw new AppError('Employee not found in your assigned company/branch.', 403);
  }
  const { rows } = await db.query(
    `UPDATE employee_tracker_credentials
     SET is_active = $1, updated_at = CURRENT_TIMESTAMP
     WHERE employee_id = $2
     RETURNING id, employee_id, username, is_active`,
    [Boolean(isActive), employeeId]
  );
  if (rows.length === 0) {
    throw new AppError('Field tracking credentials not set yet for this employee.', 404);
  }
  return rows[0];
};

// ============================================================================
// TRACKER ADMIN: DELEGATE ADMIN TRACKING ACCESS TO BRANCH ADMIN / COMPANY ADMIN / EMPLOYEE
// ============================================================================

exports.listAccessCandidates = async (user) => {
  await ensureWorkAreaTrackingSchema();
  const role = normalizeRole(user.role);
  const compId = user.has_tracker_admin_access
    ? (user.tracker_company_id || user.assigned_company_id || user.company_id)
    : (user.assigned_company_id || user.company_id);

  if (!compId && !isSuperAdmin(role)) {
    return [];
  }

  const params = [];
  const compCond = compId
    ? `AND COALESCE(u.company_id, e.company_id) = $${params.push(compId)}`
    : '';

  const { rows } = await db.query(
    `SELECT u.id AS user_id, u.email,
            COALESCE(NULLIF(TRIM(e.first_name), ''), u.first_name) AS first_name,
            COALESCE(NULLIF(TRIM(e.last_name), ''), u.last_name) AS last_name,
            e.id AS employee_id, e.employee_code,
            r.name AS role_name,
            b.branch_name AS user_branch_name,
            g.id AS grant_id, g.target_type, g.scope_branch_id, g.is_active AS has_access,
            gb.branch_name AS scope_branch_name, g.created_at AS granted_at
     FROM users u
     JOIN roles r ON u.role_id = r.id
     LEFT JOIN employees e ON e.user_id = u.id AND e.deleted_at IS NULL
     LEFT JOIN branches b ON COALESCE(u.branch_id, e.branch_id) = b.id
     LEFT JOIN tracker_portal_access_grants g ON g.user_id = u.id AND g.is_active = true
     LEFT JOIN branches gb ON g.scope_branch_id = gb.id
     WHERE u.deleted_at IS NULL
       AND u.is_active = true
       AND UPPER(REPLACE(r.name, ' ', '_')) NOT IN ('SUPER_ADMIN', 'TRACKER_ADMIN', 'TRACKING_ADMIN')
       ${compCond}
     ORDER BY (g.id IS NOT NULL) DESC,
              CASE
                WHEN UPPER(REPLACE(r.name, ' ', '_')) = 'COMPANY_ADMIN' THEN 1
                WHEN UPPER(REPLACE(r.name, ' ', '_')) IN ('BRANCH_ADMIN', 'HR') THEN 2
                ELSE 3
              END ASC,
              u.first_name ASC`,
    params
  );

  return rows.map((r) => ({
    ...r,
    full_name: `${r.first_name || ''} ${r.last_name || ''}`.trim() || r.email,
    has_access: Boolean(r.has_access),
    normalized_role: normalizeRole(r.role_name)
  }));
};

exports.grantTrackerAccess = async (user, data) => {
  await ensureWorkAreaTrackingSchema();
  const role = normalizeRole(user.role);
  const { userId, scopeBranchId = null } = data;
  if (!userId) {
    throw new AppError('Please select a user (Company Admin, Branch Admin, or Employee) to grant access.', 400);
  }

  const compId = user.has_tracker_admin_access
    ? (user.tracker_company_id || user.assigned_company_id || user.company_id)
    : (user.assigned_company_id || user.company_id);

  const targetRes = await db.query(
    `SELECT u.id, u.email, COALESCE(u.company_id, e.company_id) AS company_id,
            e.id AS employee_id, r.name AS role_name
     FROM users u
     JOIN roles r ON u.role_id = r.id
     LEFT JOIN employees e ON e.user_id = u.id AND e.deleted_at IS NULL
     WHERE u.id = $1 AND u.deleted_at IS NULL AND u.is_active = true`,
    [userId]
  );
  if (targetRes.rows.length === 0) {
    throw new AppError('Selected user not found or inactive.', 404);
  }
  const target = targetRes.rows[0];
  const effectiveCompanyId = isSuperAdmin(role) ? (target.company_id || compId) : compId;
  if (!isSuperAdmin(role) && (!effectiveCompanyId || target.company_id !== effectiveCompanyId)) {
    throw new AppError('You can only grant Tracker Admin access to users inside your assigned company.', 403);
  }

  const targetRole = normalizeRole(target.role_name);
  let targetType = 'EMPLOYEE';
  if (targetRole === 'COMPANY_ADMIN' || targetRole === 'ADMIN') targetType = 'COMPANY_ADMIN';
  else if (targetRole === 'BRANCH_ADMIN' || targetRole === 'HR') targetType = 'BRANCH_ADMIN';

  let branchScope = scopeBranchId || null;
  if (branchScope) {
    const bChk = await db.query(
      'SELECT id FROM branches WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL',
      [branchScope, effectiveCompanyId]
    );
    if (bChk.rows.length === 0) {
      throw new AppError('Selected scope branch does not belong to this company.', 400);
    }
  }

  const { rows } = await db.query(
    `INSERT INTO tracker_portal_access_grants
       (user_id, employee_id, company_id, scope_branch_id, target_type, is_active, granted_by)
     VALUES ($1, $2, $3, $4, $5, true, $6)
     ON CONFLICT (user_id) DO UPDATE SET
       company_id = EXCLUDED.company_id,
       scope_branch_id = EXCLUDED.scope_branch_id,
       target_type = EXCLUDED.target_type,
       is_active = true,
       granted_by = EXCLUDED.granted_by,
       updated_at = CURRENT_TIMESTAMP
     RETURNING *`,
    [target.id, target.employee_id || null, effectiveCompanyId, branchScope, targetType, user.id]
  );

  return rows[0];
};

exports.revokeTrackerAccess = async (user, targetUserId) => {
  await ensureWorkAreaTrackingSchema();
  const role = normalizeRole(user.role);
  const compId = user.has_tracker_admin_access
    ? (user.tracker_company_id || user.assigned_company_id || user.company_id)
    : (user.assigned_company_id || user.company_id);

  const values = [targetUserId];
  let extra = '';
  if (!isSuperAdmin(role)) {
    values.push(compId);
    extra = ` AND company_id = $${values.length}`;
  }

  const { rowCount } = await db.query(
    `UPDATE tracker_portal_access_grants
     SET is_active = false, updated_at = CURRENT_TIMESTAMP
     WHERE user_id = $1${extra}`,
    values
  );
  if (rowCount === 0) {
    throw new AppError('Access grant not found.', 404);
  }
  return { userId: targetUserId, revoked: true };
};

exports.ensureSchema = ensureWorkAreaTrackingSchema;

// Offline GPS Queue Batch Sync — replays queued readings in chronological order preserving original timestamps
exports.batchSyncPings = async (user, { pings = [] }, io) => {
  await ensureWorkAreaTrackingSchema();
  if (!Array.isArray(pings) || pings.length === 0) {
    return { synced: 0, results: [] };
  }
  const ordered = [...pings]
    .filter((p) => p && Number.isFinite(Number(p.latitude)) && Number.isFinite(Number(p.longitude)))
    .sort((a, b) => new Date(a.recordedAt || 0).getTime() - new Date(b.recordedAt || 0).getTime())
    .slice(0, 200);

  const results = [];
  for (const p of ordered) {
    try {
      const r = await exports.recordPing(user, { ...p, isDelayedSync: true }, io);
      results.push({ ok: true, recordedAt: p.recordedAt || null, gpsState: r.gpsState, eventTriggered: r.eventTriggered });
    } catch (err) {
      results.push({ ok: false, recordedAt: p.recordedAt || null, error: err.message });
    }
  }
  return { synced: results.filter((r) => r.ok).length, total: ordered.length, results };
};


exports.uploadWorkPhoto = async (user, { photoType, photoData, latitude, longitude, address }) => {
  await ensureWorkAreaTrackingSchema();
  const emp = await getEmployeeProfile(user);
  const colMap = {
    face_punch_in: { photo: 'face_punch_in_photo' },
    before_work: { photo: 'before_work_photo', lat: 'before_work_lat', lng: 'before_work_lng', addr: 'before_work_address', at: 'before_work_at' },
    after_work: { photo: 'after_work_photo', lat: 'after_work_lat', lng: 'after_work_lng', addr: 'after_work_address', at: 'after_work_at' }
  };
  const cols = colMap[photoType];
  if (!cols) throw new AppError('Invalid photoType. Use face_punch_in, before_work, or after_work.', 400);
  if (!photoData || typeof photoData !== 'string') throw new AppError('photoData is required.', 400);

  let query = `UPDATE work_area_tracking_sessions SET ${cols.photo} = $1`;
  const params = [photoData];
  if (cols.at) {
    query += `, ${cols.at} = NOW()`;
  }
  if (cols.lat && latitude != null && longitude != null) {
    params.push(Number(latitude), Number(longitude), address || null);
    query += `, ${cols.lat} = $2, ${cols.lng} = $3, ${cols.addr} = $4`;
  }
  params.push(emp.id);
  query += ` WHERE id = (SELECT id FROM work_area_tracking_sessions WHERE employee_id = $${params.length} ORDER BY started_at DESC LIMIT 1) RETURNING id, ${cols.photo}`;

  const { rows } = await db.query(query, params);
  if (rows.length === 0) {
    throw new AppError('Please Punch In first before uploading work photos.', 400);
  }
  return rows[0];
};


exports.fieldEmployeeFaceLogin = async ({ proof, photoData, facePhoto, latitude, longitude, accuracy, address, deviceId, deviceFingerprint, deviceName }, io) => {
  await ensureWorkAreaTrackingSchema();
  const capturedPhoto = photoData || facePhoto || null;
  const devId = deviceId || deviceFingerprint || null;
  const latNum = latitude != null ? Number(latitude) : null;
  const lngNum = longitude != null ? Number(longitude) : null;
  const addrText = address || (latNum != null && lngNum != null ? `${latNum.toFixed(5)}, ${lngNum.toFixed(5)}` : null);

  if (!devId) throw new AppError('Use your approved phone.', 403);
  // Limit matching to the approved phone. Never search across unrelated employers.
  const { rows } = await db.query(
    `SELECT e.id AS emp_id, e.employee_code, e.first_name, e.last_name, e.created_by,
            e.company_id, e.branch_id, u.id AS user_id, u.email
     FROM employee_registered_devices d
     JOIN employees e ON e.id = d.employee_id
     LEFT JOIN users u ON u.id = e.user_id
     WHERE d.device_id = $1 AND d.approval_status = 'approved'
       AND e.deleted_at IS NULL AND e.status = 'active' AND e.approval_status = 'approved'
       AND (e.user_id IS NULL OR (u.is_active AND u.deleted_at IS NULL)) LIMIT 2`, [devId]);
  if (rows.length !== 1) throw new AppError('Use your approved phone or sign in with your password.', 403);
  const best = rows[0];
  const match = await verifyFieldScan({ ...best, id: best.emp_id },
    { proof, facePhoto: capturedPhoto, deviceId: devId, deviceName }, 'login', best.user_id);
  const { confidence: matchConfidence, distance: minDist } = match;
  const livenessVerified = true;

  // Enforce single active device session!
  let sessionId = null;
  try {
    sessionId = await checkAndClaimActiveSession(best.emp_id, devId, deviceName);
  } catch (err) {
    await logFaceAttempt({
      companyId: best.company_id, branchId: best.branch_id, employeeId: best.emp_id, supervisorUserId: best.created_by,
      attemptType: 'face_login', status: 'device_blocked', matchConfidence, distance: Number(minDist.toFixed(4)),
      livenessVerified: Boolean(livenessVerified), photoData: capturedPhoto, latitude: latNum, longitude: lngNum,
      address: addrText, deviceId: devId, deviceName, reason: err.message
    });
    throw err;
  }

  const token = jwt.sign(
    {
      id: best.user_id || best.emp_id,
      email: best.email || `${best.employee_code}@field.local`,
      role: 'EMPLOYEE',
      company_id: best.company_id,
      branch_id: best.branch_id,
      employee_id: best.emp_id,
      employeeId: best.emp_id,
      fieldTracker: true,
      sid: sessionId
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '365d' }
  );

  const userObj = {
    id: best.user_id || best.emp_id,
    email: best.email || `${best.employee_code}@field.local`,
    role: 'EMPLOYEE',
    company_id: best.company_id,
    branch_id: best.branch_id,
    employee_id: best.emp_id,
    employeeCode: best.employee_code,
    firstName: best.first_name,
    lastName: best.last_name,
    isFieldTracker: true
  };

  // Auto Punch-In & Start Live Tracking
  let trackingStarted = false;
  let punchNote = null;
  if (latNum != null && lngNum != null) {
    try {
      const pRes = await punchIn(
        userObj,
        {
          workAreaId: 'ALL',
          latitude: latNum,
          longitude: lngNum,
          accuracy: accuracy ? Number(accuracy) : undefined,
          address: addrText,
          facePhoto: capturedPhoto,
          livenessVerified: Boolean(livenessVerified),
          attemptType: 'face_login',
          deviceId: devId,
          deviceName
        },
        io, match
      );
      trackingStarted = Boolean(pRes?.trackingStarted);
      punchNote = pRes?.warningMessage || pRes?.trackingNote || null;
    } catch (err) {
      punchNote = err.message;
      console.warn('[FaceLogin] Auto punch-in/track warning:', err.message);
    }
  } else {
    punchNote = 'Allow GPS to mark attendance.';
    await logFaceAttempt({
      companyId: best.company_id, branchId: best.branch_id, employeeId: best.emp_id, supervisorUserId: best.created_by,
      attemptType: 'face_login', status: 'success', matchConfidence, distance: Number(minDist.toFixed(4)),
      livenessVerified: Boolean(livenessVerified), photoData: capturedPhoto, latitude: latNum, longitude: lngNum,
      address: addrText, deviceId: devId, deviceName, reason: 'Face login successful (GPS unavailable for auto punch-in)'
    });
  }

  return { token, user: userObj, trackingStarted, punchNote, matchConfidence };
};

// ─── 1-Click: Assign Employee's Current Walked Outside Path as Official Route ─
exports.assignCurrentPathAsRoute = async (user, sessionId, data = {}, io) => {
  await ensureWorkAreaTrackingSchema();
  const sRes = await db.query(
    `SELECT s.*, e.employee_code, e.company_id, e.branch_id, e.created_by AS supervisor_id,
            TRIM(COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,'')) AS employee_name
     FROM work_area_tracking_sessions s
     JOIN employees e ON s.employee_id = e.id
     WHERE s.id = $1 LIMIT 1`,
    [sessionId]
  );
  if (!sRes.rows[0]) {
    throw new AppError('Tracking session not found.', 404);
  }
  const sess = sRes.rows[0];
  if (isBranchAdmin(normalizeRole(user?.role)) && !user?.has_tracker_admin_access && sess.supervisor_id !== user.id) {
    throw new AppError('You can only update routes for employees assigned to you.', 403);
  }

  const logsRes = await db.query(
    `SELECT latitude, longitude, recorded_at
     FROM employee_location_logs
     WHERE session_id = $1
       AND latitude IS NOT NULL AND longitude IS NOT NULL
     ORDER BY recorded_at ASC
     LIMIT 600`,
    [sessionId]
  );

  // Downsample GPS trail so points are spaced >= 6m apart and max ~80 points
  const rawPts = logsRes.rows
    .map((r) => ({ lat: Number(r.latitude), lng: Number(r.longitude) }))
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));

  const simplified = [];
  for (const pt of rawPts) {
    if (simplified.length === 0) {
      simplified.push(pt);
    } else {
      const prev = simplified[simplified.length - 1];
      if (haversineDistanceM(prev.lat, prev.lng, pt.lat, pt.lng) >= 6) {
        simplified.push(pt);
      }
    }
  }
  if (sess.last_lat && sess.last_lng) {
    const endPt = { lat: Number(sess.last_lat), lng: Number(sess.last_lng) };
    const last = simplified[simplified.length - 1];
    if (!last || haversineDistanceM(last.lat, last.lng, endPt.lat, endPt.lng) >= 2) {
      simplified.push(endPt);
    }
  }
  let finalPts = simplified;
  if (finalPts.length > 80) {
    const step = (finalPts.length - 1) / 79;
    finalPts = Array.from({ length: 80 }, (_, idx) => simplified[Math.round(idx * step)]);
  }

  const isPath = finalPts.length >= 2;
  const center = finalPts[0] || { lat: Number(sess.last_lat), lng: Number(sess.last_lng) };
  if (!Number.isFinite(center.lat) || !Number.isFinite(center.lng)) {
    throw new AppError('No live GPS path available for this employee yet.', 400);
  }

  const radiusM = Math.max(50, Math.min(2000, Number(data.radiusM) || 120));
  const dateLabel = moment().tz(TZ).format('DD MMM');
  const routeName = String(data.routeName || '').trim() || `${sess.employee_name || sess.employee_code} Path (${dateLabel})`;

  const insRoute = await db.query(
    `INSERT INTO employee_work_areas (
       employee_id, company_id, branch_id, route_name, description,
       latitude, longitude, radius_m, route_type, coverage_mode,
       path_points, waypoints, is_active, created_by
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'on_route',$10::jsonb,'[]'::jsonb,true,$11)
     RETURNING *`,
    [
      sess.employee_id,
      sess.company_id,
      sess.branch_id,
      routeName,
      `Assigned from live walked path on ${dateLabel} (auto-approved as INSIDE route)`,
      center.lat,
      center.lng,
      radiusM,
      isPath ? 'path' : 'circle',
      JSON.stringify(isPath ? finalPts : []),
      user.id
    ]
  );
  const newRoute = insRoute.rows[0];

  // Immediately switch session to INSIDE with zero distance & clear open exit alerts!
  const updSess = await db.query(
    `UPDATE work_area_tracking_sessions
     SET work_area_id = $2,
         route_mode = 'all',
         current_zone_status = 'inside',
         outside_since = NULL,
         pending_outside_since = NULL,
         pending_outside_count = 0,
         last_distance_m = 0,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $1
     RETURNING *`,
    [sessionId, newRoute.id]
  );

  await db.query(
    `UPDATE work_area_exits
     SET returned_at = COALESCE(returned_at, CURRENT_TIMESTAMP),
         admin_status = 'approved',
         incident_status = 'closed',
         closure_reason = 'Admin assigned current live path as official route',
         admin_remarks = COALESCE(admin_remarks, 'Auto-closed when Admin assigned walked path as inside route'),
         reviewed_by = $2,
         reviewed_at = CURRENT_TIMESTAMP,
         updated_at = CURRENT_TIMESTAMP
     WHERE session_id = $1 AND returned_at IS NULL`,
    [sessionId, user.id]
  );

  if (io) {
    io.emit('work_area:ping', {
      sessionId,
      employeeId: sess.employee_id,
      employeeName: sess.employee_name,
      zoneStatus: 'inside',
      distanceM: 0,
      newRouteId: newRoute.id
    });
  }

  return {
    route: newRoute,
    session: updSess.rows[0],
    pointsCount: finalPts.length
  };
};

// ─── Full Employee Overview (Profile, Face, Attendance, Routes, Supervisor) ───
exports.getEmployeeOverview = async (user, employeeId) => {
  await ensureWorkAreaTrackingSchema();
  const [empRes, routesRes, attRes, faceLogsRes, sessRes, supRes] = await Promise.all([
    db.query(
      `SELECT e.id, e.employee_code, e.first_name, e.last_name,
              TRIM(COALESCE(e.first_name,'') || ' ' || COALESCE(e.last_name,'')) AS full_name,
              e.contact_number AS phone,
              u.email AS email,
              e.company_id, e.branch_id, e.created_by AS supervisor_id,
              b.branch_name, d.name AS department_name,
              TRIM(COALESCE(sup.first_name,'') || ' ' || COALESCE(sup.last_name,'')) AS supervisor_name,
              etc.username AS tracker_username,
              (e.face_descriptor IS NOT NULL) AS has_face_descriptor,
              e.active_session_id, e.active_device_id, e.active_device_name, e.active_session_started_at,
              (SELECT COALESCE(fer.captures->0->>'photoData', fer.captures->0->>'photoDataUrl', fer.captures->0->>'photo')
               FROM face_enrollment_requests fer
               WHERE fer.employee_id = e.id ORDER BY fer.created_at DESC LIMIT 1) AS registered_face_photo,
              (SELECT fer.status FROM face_enrollment_requests fer
               WHERE fer.employee_id = e.id ORDER BY fer.created_at DESC LIMIT 1) AS face_status,
              rd.device_name AS registered_device_name, rd.approval_status AS device_approval_status
       FROM employees e
       LEFT JOIN users u ON u.id = e.user_id
       LEFT JOIN branches b ON b.id = e.branch_id
       LEFT JOIN departments d ON d.id = e.department_id
       LEFT JOIN users sup ON sup.id = e.created_by
       LEFT JOIN employee_tracker_credentials etc ON etc.employee_id = e.id
       LEFT JOIN employee_registered_devices rd ON rd.employee_id = e.id
       WHERE e.id = $1 AND e.deleted_at IS NULL LIMIT 1`,
      [employeeId]
    ),
    db.query(
      `SELECT id, route_name, route_type, radius_m, coverage_mode, latitude, longitude, created_at
       FROM employee_work_areas
       WHERE employee_id = $1 AND is_active = true
       ORDER BY created_at DESC`,
      [employeeId]
    ),
    db.query(
      `SELECT date, status, check_in, check_out, verification_source,
              check_in_photo, check_out_photo, check_in_lat, check_in_lng, check_in_address
       FROM attendance
       WHERE employee_id = $1
       ORDER BY date DESC LIMIT 15`,
      [employeeId]
    ),
    db.query(
      `SELECT id, attempt_type, status, match_confidence, distance, liveness_verified, photo_data, reason, attempted_at
       FROM face_attendance_logs
       WHERE employee_id = $1
       ORDER BY attempted_at DESC LIMIT 10`,
      [employeeId]
    ),
    db.query(
      `SELECT id, status, current_zone_status, last_lat, last_lng, last_address, last_distance_m, last_ping_at, device_name, started_at
       FROM work_area_tracking_sessions
       WHERE employee_id = $1 AND status = 'active'
       ORDER BY started_at DESC LIMIT 1`,
      [employeeId]
    ),
    db.query(
      `SELECT u.id, TRIM(COALESCE(u.first_name,'') || ' ' || COALESCE(u.last_name,'')) AS full_name, r.name AS role
       FROM users u
       JOIN roles r ON u.role_id = r.id
       WHERE u.deleted_at IS NULL AND u.is_active = true
         AND UPPER(REPLACE(r.name,' ','_')) IN ('SUPERVISOR','BRANCH_ADMIN','TRACKER_ADMIN','ADMIN','COMPANY_ADMIN','SUPER_ADMIN')
       ORDER BY r.name ASC, u.first_name ASC`
    )
  ]);

  if (!empRes.rows[0]) {
    throw new AppError('Employee not found.', 404);
  }
  const emp = empRes.rows[0];
  if (isBranchAdmin(normalizeRole(user?.role)) && !user?.has_tracker_admin_access && emp.supervisor_id !== user.id) {
    throw new AppError('You can only view employees assigned to you.', 403);
  }
  return {
    employee: emp,
    routes: routesRes.rows,
    recentAttendance: attRes.rows,
    recentFaceLogs: faceLogsRes.rows,
    activeSession: sessRes.rows[0] || null,
    supervisors: supRes.rows
  };
};

exports.assignEmployeeSupervisor = async (user, employeeId, supervisorId) => {
  await ensureWorkAreaTrackingSchema();
  if (isBranchAdmin(normalizeRole(user?.role)) && !user?.has_tracker_admin_access) {
    throw new AppError('Only Admin can reassign an employee to a different supervisor.', 403);
  }
  const supVal = supervisorId && String(supervisorId).trim() ? String(supervisorId).trim() : null;
  const upd = await db.query(
    `UPDATE employees SET created_by = $2, updated_at = CURRENT_TIMESTAMP
     WHERE id = $1 AND deleted_at IS NULL
     RETURNING id, created_by`,
    [employeeId, supVal]
  );
  if (!upd.rows[0]) throw new AppError('Employee not found.', 404);
  let supervisorName = 'Admin';
  if (supVal) {
    const s = await db.query(`SELECT TRIM(COALESCE(first_name,'') || ' ' || COALESCE(last_name,'')) AS n FROM users WHERE id = $1 LIMIT 1`, [supVal]);
    if (s.rows[0]?.n) supervisorName = s.rows[0].n;
  }
  return { employeeId, supervisorId: supVal, supervisorName };
};

// ============================================================================
// MONTHLY ATTENDANCE & EXACT INSIDE-ROUTE HOURS MATRIX REPORT
// ============================================================================

function parseTimeToHours(timeStr) {
  if (!timeStr) return null;
  const parts = String(timeStr).trim().split(':');
  const h = Number(parts[0]);
  const m = Number(parts[1] || 0);
  const s = Number(parts[2] || 0);
  if (!Number.isFinite(h) || !Number.isFinite(m) || !Number.isFinite(s)) return null;
  return h + m / 60 + s / 3600;
}

function shiftDurationHours(shiftStart, shiftEnd, fallbackHours = 8) {
  const s = parseTimeToHours(shiftStart);
  const e = parseTimeToHours(shiftEnd);
  if (s == null || e == null) return fallbackHours;
  let diff = e - s;
  if (diff <= 0) diff += 24; // handle overnight shift
  return diff > 0 && diff <= 24 ? Number(diff.toFixed(2)) : fallbackHours;
}

function formatHoursHM(hours) {
  const totalMin = Math.max(0, Math.round((Number(hours) || 0) * 60));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

function toIsoDate(year, month1, day) {
  return `${year}-${String(month1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

exports.getMonthlyAttendanceRouteReport = async (user, query = {}) => {
  await ensureWorkAreaTrackingSchema();
  const role = normalizeRole(user?.role);
  const nowIST = moment().tz(TZ);
  const rawMonth = String(query.month || nowIST.format('YYYY-MM')).trim();
  const mMatch = rawMonth.match(/^(\d{4})-(\d{2})$/);
  const year = mMatch ? Number(mMatch[1]) : nowIST.year();
  const month1 = mMatch ? Number(mMatch[2]) : (nowIST.month() + 1);
  if (month1 < 1 || month1 > 12 || year < 2020 || year > 2100) {
    throw new AppError('Invalid month format. Use YYYY-MM.', 400);
  }

  const monthStr = `${year}-${String(month1).padStart(2, '0')}`;
  const daysInMonth = moment.tz(`${monthStr}-01`, 'YYYY-MM-DD', TZ).daysInMonth();
  const startDate = toIsoDate(year, month1, 1);
  const endDate = toIsoDate(year, month1, daysInMonth);
  const todayStr = nowIST.format('YYYY-MM-DD');

  const employeeIdFilter = query.employeeId && String(query.employeeId).trim() && String(query.employeeId).toUpperCase() !== 'ALL'
    ? String(query.employeeId).trim()
    : null;

  const empValues = [];
  const empConds = buildTenantFilter(user, 'e', empValues);
  empConds.push(`e.status = 'active'`);
  // Multi-supervisor strict data isolation
  if (isBranchAdmin(role) && !user?.has_tracker_admin_access) {
    empValues.push(user.id);
    empConds.push(`e.created_by = $${empValues.length}::uuid`);
  }
  if (employeeIdFilter) {
    empValues.push(employeeIdFilter);
    empConds.push(`e.id = $${empValues.length}::uuid`);
  }

  const { rows: employees } = await db.query(
    `SELECT e.id, e.employee_code, e.company_id,
            COALESCE(e.joining_date, (e.created_at AT TIME ZONE 'Asia/Kolkata')::date)::text AS joined_date,
            TRIM(COALESCE(e.first_name, '') || ' ' || COALESCE(e.last_name, '')) AS employee_name,
            COALESCE(NULLIF(TRIM(COALESCE(sup.first_name, '') || ' ' || COALESCE(sup.last_name, '')), ''), 'Admin') AS supervisor_name,
            b.branch_name
     FROM employees e
     LEFT JOIN users sup ON e.created_by = sup.id
     LEFT JOIN branches b ON e.branch_id = b.id
     WHERE ${empConds.join(' AND ')}
     ORDER BY e.first_name ASC, e.last_name ASC, e.employee_code ASC`,
    empValues
  );

  if (employeeIdFilter && employees.length === 0) {
    throw new AppError('Employee not found or outside your assigned team.', 404);
  }

  const dayHeaders = [];
  for (let d = 1; d <= daysInMonth; d++) {
    dayHeaders.push({
      day: String(d).padStart(2, '0'),
      date: toIsoDate(year, month1, d),
      weekday: moment.tz(toIsoDate(year, month1, d), 'YYYY-MM-DD', TZ).day(), // 0=Sun..6=Sat
      isFuture: toIsoDate(year, month1, d) > todayStr
    });
  }

  if (employees.length === 0) {
    return {
      month: monthStr,
      monthLabel: moment.tz(`${monthStr}-01`, 'YYYY-MM-DD', TZ).format('MMMM YYYY'),
      startDate,
      endDate,
      daysInMonth,
      dayHeaders,
      standardHoursPerDay: 8,
      employees: [],
      summary: { totalEmployees: 0, totalAssignedHours: 0, totalInsideRouteHours: 0, totalOutsideRouteHours: 0 }
    };
  }

  const empIds = employees.map((e) => e.id);
  const companyId = user?.company_id || employees[0]?.company_id || null;

  const [policyRes, attRes, rosterRes, sessRes, logsRes] = await Promise.all([
    db.query(
      `SELECT standard_hours_per_day, shift_start_time, shift_end_time, weekly_off_days
       FROM attendance_policy_settings
       WHERE company_id = $1::uuid OR company_id IS NULL
       ORDER BY (company_id IS NULL) ASC, effective_from DESC
       LIMIT 1`,
      [companyId]
    ),
    db.query(
      `SELECT employee_id, date::text AS date_str, status, check_in::text AS check_in, check_out::text AS check_out, work_hours
       FROM attendance
       WHERE employee_id = ANY($1::uuid[])
         AND deleted_at IS NULL
         AND date >= $2::date AND date <= $3::date`,
      [empIds, startDate, endDate]
    ),
    db.query(
      `SELECT employee_id, start_date::text AS start_date, end_date::text AS end_date,
              shift_start::text AS shift_start, shift_end::text AS shift_end, shift_name,
              weekdays, is_leave, is_cancelled, status
       FROM street_rosters
       WHERE employee_id = ANY($1::uuid[])
         AND COALESCE(is_cancelled, false) = false
         AND start_date <= $3::date AND end_date >= $2::date
       ORDER BY start_date ASC`,
      [empIds, startDate, endDate]
    ),
    db.query(
      `SELECT employee_id, tracking_date::text AS date_str,
              SUM(COALESCE(inside_minutes, 0))::float AS inside_minutes,
              SUM(COALESCE(outside_minutes, 0))::float AS outside_minutes,
              SUM(COALESCE(break_minutes, 0))::float AS break_minutes,
              SUM(COALESCE(target_minutes, 0))::float AS target_minutes
       FROM work_area_tracking_sessions
       WHERE employee_id = ANY($1::uuid[])
         AND tracking_date >= $2::date AND tracking_date <= $3::date
       GROUP BY employee_id, tracking_date`,
      [empIds, startDate, endDate]
    ),
    db.query(
      `SELECT employee_id, session_id, is_outside,
              (recorded_at AT TIME ZONE 'Asia/Kolkata')::date::text AS date_str,
              recorded_at
       FROM employee_location_logs
       WHERE employee_id = ANY($1::uuid[])
         AND recorded_at >= ($2::date::timestamp AT TIME ZONE 'Asia/Kolkata')
         AND recorded_at < (($3::date + 1)::timestamp AT TIME ZONE 'Asia/Kolkata')
       ORDER BY employee_id, session_id, recorded_at ASC`,
      [empIds, startDate, endDate]
    )
  ]);

  const policy = policyRes.rows[0] || {};
  const stdHours = Number(policy.standard_hours_per_day || 8) || 8;
  const weeklyOffs = Array.isArray(policy.weekly_off_days)
    ? policy.weekly_off_days.map((n) => Number(n))
    : [0];

  const attMap = new Map();
  for (const a of attRes.rows) {
    attMap.set(`${a.employee_id}|${a.date_str.slice(0, 10)}`, a);
  }

  const rostersByEmp = new Map();
  for (const r of rosterRes.rows) {
    const k = String(r.employee_id);
    if (!rostersByEmp.has(k)) rostersByEmp.set(k, []);
    rostersByEmp.get(k).push(r);
  }

  const sessMap = new Map();
  for (const s of sessRes.rows) {
    sessMap.set(`${s.employee_id}|${s.date_str.slice(0, 10)}`, s);
  }

  // Exact inside-route & outside-route seconds from real GPS ping intervals (gap-capped at 10 min / 600s)
  const MAX_GAP_SEC = 600;
  const DEFAULT_SINGLE_PING_SEC = 30;
  const logDurationMap = new Map(); // key: emp|date -> { insideSec, outsideSec, pingCount }
  let prev = null;
  for (const row of logsRes.rows) {
    const dateKey = String(row.date_str).slice(0, 10);
    const mapKey = `${row.employee_id}|${dateKey}`;
    if (!logDurationMap.has(mapKey)) {
      logDurationMap.set(mapKey, { insideSec: 0, outsideSec: 0, pingCount: 0 });
    }
    const bucket = logDurationMap.get(mapKey);
    bucket.pingCount += 1;

    const tsMs = new Date(row.recorded_at).getTime();
    if (prev && prev.employee_id === row.employee_id && prev.session_id === row.session_id && prev.dateKey === dateKey) {
      const gapSec = Math.max(0, Math.min(MAX_GAP_SEC, (tsMs - prev.tsMs) / 1000));
      const prevKey = `${prev.employee_id}|${prev.dateKey}`;
      const prevBucket = logDurationMap.get(prevKey);
      if (prev.is_outside) prevBucket.outsideSec += gapSec;
      else prevBucket.insideSec += gapSec;
    } else if (bucket.pingCount === 1) {
      // Minimal credit for a single standalone ping
      if (row.is_outside) bucket.outsideSec += DEFAULT_SINGLE_PING_SEC;
      else bucket.insideSec += DEFAULT_SINGLE_PING_SEC;
    }

    prev = {
      employee_id: row.employee_id,
      session_id: row.session_id,
      dateKey,
      tsMs,
      is_outside: Boolean(row.is_outside)
    };
  }

  let grandAssigned = 0;
  let grandInside = 0;
  let grandOutside = 0;

  const reportRows = employees.map((emp) => {
    const empRosters = rostersByEmp.get(String(emp.id)) || [];
    const hasMonthlyRosters = empRosters.length > 0;
    const joinedDate = String(emp.joined_date || '').slice(0, 10) || startDate;
    let presentDays = 0;
    let halfDays = 0;
    let leaveDays = 0;
    let absentDays = 0;
    let assignedTotal = 0;
    let insideTotal = 0;
    let outsideTotal = 0;

    const days = dayHeaders.map((dh) => {
      const key = `${emp.id}|${dh.date}`;
      const att = attMap.get(key) || null;
      const sess = sessMap.get(key) || null;
      const logDur = logDurationMap.get(key) || null;
      const isBeforeJoin = dh.date < joinedDate;

      // Match active roster for this date (if any)
      const dayRoster = empRosters.find((r) => {
        const s = String(r.start_date).slice(0, 10);
        const e = String(r.end_date).slice(0, 10);
        if (dh.date < s || dh.date > e) return false;
        if (Array.isArray(r.weekdays) && r.weekdays.length > 0) {
          return r.weekdays.map(Number).includes(dh.weekday);
        }
        return true;
      });

      const isWeeklyOff = weeklyOffs.includes(dh.weekday);

      // Inside & outside route hours from real GPS pings (fallback to session summary only if zero pings)
      let insideHours = 0;
      let outsideHours = 0;
      if (logDur && logDur.pingCount > 0) {
        insideHours = Number((logDur.insideSec / 3600).toFixed(2));
        outsideHours = Number((logDur.outsideSec / 3600).toFixed(2));
      } else if (sess) {
        insideHours = Number(((Number(sess.inside_minutes) || 0) / 60).toFixed(2));
        outsideHours = Number(((Number(sess.outside_minutes) || 0) / 60).toFixed(2));
      }

      const rawStatus = String(att?.status || '').toLowerCase();
      const hasWorkRecord = Boolean(rawStatus) || insideHours > 0 || outsideHours > 0;

      // Dates before employee joined (with no actual punch/GPS record) must NEVER be marked Absent or assigned hours!
      let code = '—';
      let assignedHours = 0;
      if (isBeforeJoin && !hasWorkRecord) {
        code = '—';
        assignedHours = 0;
      } else {
        if (dayRoster && !dayRoster.is_leave) {
          assignedHours = shiftDurationHours(dayRoster.shift_start, dayRoster.shift_end, stdHours);
        } else if (!dh.isFuture && !isWeeklyOff) {
          assignedHours = stdHours;
        } else if (hasWorkRecord) {
          assignedHours = stdHours;
        }

        if (rawStatus === 'present' || rawStatus === 'late' || rawStatus === 'wfh') {
          code = 'P';
          presentDays += 1;
        } else if (rawStatus === 'half_day') {
          code = 'HD';
          halfDays += 1;
        } else if (rawStatus === 'on_leave' || rawStatus === 'leave' || dayRoster?.is_leave) {
          code = 'L';
          leaveDays += 1;
        } else if (rawStatus === 'absent') {
          code = 'A';
          absentDays += 1;
        } else if (insideHours > 0 || outsideHours > 0) {
          code = 'P';
          presentDays += 1;
        } else if (isWeeklyOff && !dh.isFuture) {
          code = 'WO';
        } else if (!dh.isFuture) {
          code = 'A';
          absentDays += 1;
        }

        if (code === 'L' || code === 'WO') {
          assignedHours = 0;
        }
      }

      assignedTotal += assignedHours;
      insideTotal += insideHours;
      outsideTotal += outsideHours;

      return {
        day: dh.day,
        date: dh.date,
        code,
        before_join: isBeforeJoin && !hasWorkRecord,
        status: att?.status || null,
        check_in: att?.check_in ? String(att.check_in).slice(0, 8) : null,
        check_out: att?.check_out ? String(att.check_out).slice(0, 8) : null,
        assigned_hours: Number(assignedHours.toFixed(2)),
        inside_hours: insideHours,
        outside_hours: outsideHours,
        tracked_hours: Number((insideHours + outsideHours).toFixed(2)),
        ping_count: logDur?.pingCount || 0
      };
    });

    assignedTotal = Number(assignedTotal.toFixed(2));
    insideTotal = Number(insideTotal.toFixed(2));
    outsideTotal = Number(outsideTotal.toFixed(2));
    const trackedTotal = Number((insideTotal + outsideTotal).toFixed(2));
    const compliancePct = assignedTotal > 0 ? Math.min(100, Number(((insideTotal / assignedTotal) * 100).toFixed(1))) : 0;

    grandAssigned += assignedTotal;
    grandInside += insideTotal;
    grandOutside += outsideTotal;

    return {
      employee_id: emp.id,
      employee_code: emp.employee_code,
      employee_name: emp.employee_name,
      joined_date: joinedDate,
      supervisor_name: emp.supervisor_name,
      branch_name: emp.branch_name || 'Main',
      assigned_source: hasMonthlyRosters ? 'roster' : 'policy_default',
      present_days: presentDays,
      half_days: halfDays,
      leave_days: leaveDays,
      absent_days: absentDays,
      assigned_hours_total: assignedTotal,
      assigned_hours_formatted: formatHoursHM(assignedTotal),
      inside_route_hours_total: insideTotal,
      inside_route_hours_formatted: formatHoursHM(insideTotal),
      outside_route_hours_total: outsideTotal,
      outside_route_hours_formatted: formatHoursHM(outsideTotal),
      total_tracked_hours: trackedTotal,
      compliance_pct: compliancePct,
      days
    };
  });

  return {
    month: monthStr,
    monthLabel: moment.tz(`${monthStr}-01`, 'YYYY-MM-DD', TZ).format('MMMM YYYY'),
    startDate,
    endDate,
    daysInMonth,
    dayHeaders,
    standardHoursPerDay: stdHours,
    employees: reportRows,
    summary: {
      totalEmployees: reportRows.length,
      totalAssignedHours: Number(grandAssigned.toFixed(2)),
      totalAssignedFormatted: formatHoursHM(grandAssigned),
      totalInsideRouteHours: Number(grandInside.toFixed(2)),
      totalInsideRouteFormatted: formatHoursHM(grandInside),
      totalOutsideRouteHours: Number(grandOutside.toFixed(2)),
      totalOutsideRouteFormatted: formatHoursHM(grandOutside)
    }
  };
};

function buildMonthlyMatrixRows(report) {
  const headers = [
    'Employee Name',
    'Code',
    'Joined Date',
    'Supervisor',
    ...report.dayHeaders.map((d) => d.day),
    'Present',
    'Half Day',
    'Leave',
    'Absent',
    'Assigned Hours',
    'Inside Route Hours',
    'Outside Route Hours',
    'Compliance %'
  ];
  const rows = report.employees.map((e) => [
    e.employee_name,
    e.employee_code || '',
    e.joined_date || '',
    e.supervisor_name || 'Admin',
    ...e.days.map((d) => {
      if (d.inside_hours > 0) return `${d.code} (${d.inside_hours.toFixed(1)}h)`;
      return d.code;
    }),
    e.present_days,
    e.half_days,
    e.leave_days,
    e.absent_days,
    e.assigned_hours_total,
    e.inside_route_hours_total,
    e.outside_route_hours_total,
    `${e.compliance_pct}%`
  ]);
  return { headers, rows };
}

exports.buildMonthlyAttendanceXlsxBuffer = (report) => {
  const XLSX = require('xlsx');
  const { headers, rows } = buildMonthlyMatrixRows(report);
  const titleRow = [`Siddhivinayak Group — Monthly Attendance & Inside-Route Hours Report (${report.monthLabel})`];
  const noteRow = ['Inside Route Hours are calculated strictly from GPS pings inside the assigned tracking route (gaps capped at 10m).'];
  const aoa = [titleRow, noteRow, [], headers, ...rows];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [
    { wch: 24 }, // Employee Name
    { wch: 10 }, // Code
    { wch: 12 }, // Joined Date
    { wch: 18 }, // Supervisor
    ...report.dayHeaders.map(() => ({ wch: 9 })), // 01..31
    { wch: 9 }, // Present
    { wch: 9 }, // Half Day
    { wch: 7 }, // Leave
    { wch: 8 }, // Absent
    { wch: 15 }, // Assigned Hours
    { wch: 18 }, // Inside Route Hours
    { wch: 18 }, // Outside Route Hours
    { wch: 13 }  // Compliance %
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Monthly Attendance');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
};

exports.buildMonthlyAttendanceCsv = (report) => {
  const { headers, rows } = buildMonthlyMatrixRows(report);
  const esc = (v) => {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
};
