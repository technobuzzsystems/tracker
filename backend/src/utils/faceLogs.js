const crypto = require('crypto');
const db = require('../config/database');
const AppError = require('./AppError');

let initialized = false;

async function ensureFaceAndSessionSchema() {
  if (initialized) return;
  await db.query(`
    CREATE TABLE IF NOT EXISTS face_attendance_logs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      company_id UUID,
      branch_id UUID,
      employee_id UUID REFERENCES employees(id) ON DELETE SET NULL,
      supervisor_user_id UUID,
      attempt_type VARCHAR(40) NOT NULL DEFAULT 'self_punch_in',
      status VARCHAR(30) NOT NULL,
      match_confidence NUMERIC(5, 2),
      distance NUMERIC(6, 4),
      liveness_verified BOOLEAN NOT NULL DEFAULT false,
      photo_data TEXT,
      latitude NUMERIC(10, 7),
      longitude NUMERIC(10, 7),
      address TEXT,
      device_id VARCHAR(180),
      device_name VARCHAR(255),
      reason TEXT,
      marked_by UUID,
      attempted_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_fal_company_time ON face_attendance_logs(company_id, attempted_at DESC);
    CREATE INDEX IF NOT EXISTS idx_fal_employee_time ON face_attendance_logs(employee_id, attempted_at DESC);
    CREATE INDEX IF NOT EXISTS idx_fal_status ON face_attendance_logs(status);

    ALTER TABLE attendance ADD COLUMN IF NOT EXISTS check_in_photo TEXT;
    ALTER TABLE attendance ADD COLUMN IF NOT EXISTS check_in_lat NUMERIC(10, 7);
    ALTER TABLE attendance ADD COLUMN IF NOT EXISTS check_in_lng NUMERIC(10, 7);
    ALTER TABLE attendance ADD COLUMN IF NOT EXISTS check_in_address TEXT;
    ALTER TABLE attendance ADD COLUMN IF NOT EXISTS check_out_photo TEXT;
    ALTER TABLE attendance ADD COLUMN IF NOT EXISTS check_out_lat NUMERIC(10, 7);
    ALTER TABLE attendance ADD COLUMN IF NOT EXISTS check_out_lng NUMERIC(10, 7);
    ALTER TABLE attendance ADD COLUMN IF NOT EXISTS check_out_address TEXT;
    ALTER TABLE attendance ADD COLUMN IF NOT EXISTS is_reviewed BOOLEAN NOT NULL DEFAULT false;
    ALTER TABLE attendance ADD COLUMN IF NOT EXISTS overtime_hours NUMERIC(6, 2) DEFAULT 0;
    ALTER TABLE attendance ADD COLUMN IF NOT EXISTS updated_by UUID;

    ALTER TABLE employees ADD COLUMN IF NOT EXISTS face_descriptor JSONB;
    ALTER TABLE employees ADD COLUMN IF NOT EXISTS active_session_id VARCHAR(128);
    ALTER TABLE employees ADD COLUMN IF NOT EXISTS active_device_id VARCHAR(180);
    ALTER TABLE employees ADD COLUMN IF NOT EXISTS active_device_name VARCHAR(255);
    ALTER TABLE employees ADD COLUMN IF NOT EXISTS active_session_started_at TIMESTAMP WITH TIME ZONE;
  `);
  initialized = true;
}

async function logFaceAttempt({
  companyId = null,
  branchId = null,
  employeeId = null,
  supervisorUserId = null,
  attemptType = 'self_punch_in',
  status = 'failed',
  matchConfidence = null,
  distance = null,
  livenessVerified = false,
  photoData = null,
  latitude = null,
  longitude = null,
  address = null,
  deviceId = null,
  deviceName = null,
  reason = null,
  markedBy = null,
}) {
  try {
    await ensureFaceAndSessionSchema();
    const safePhoto =
      typeof photoData === 'string' && photoData.startsWith('data:image/') && photoData.length < 600000
        ? photoData
        : null;
    const { rows } = await db.query(
      `INSERT INTO face_attendance_logs (
         company_id, branch_id, employee_id, supervisor_user_id,
         attempt_type, status, match_confidence, distance, liveness_verified,
         photo_data, latitude, longitude, address,
         device_id, device_name, reason, marked_by
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
       RETURNING id, status, attempted_at`,
      [
        companyId,
        branchId,
        employeeId,
        supervisorUserId,
        attemptType,
        status,
        matchConfidence != null ? Number(matchConfidence) : null,
        distance != null ? Number(distance) : null,
        Boolean(livenessVerified),
        safePhoto,
        latitude != null && Number.isFinite(Number(latitude)) ? Number(latitude) : null,
        longitude != null && Number.isFinite(Number(longitude)) ? Number(longitude) : null,
        address || null,
        deviceId || null,
        deviceName || null,
        reason || null,
        markedBy,
      ]
    );
    return rows[0] || null;
  } catch (err) {
    console.warn('[FaceLogs] logFaceAttempt warning:', err.message);
    return null;
  }
}

/**
 * Single active device session lock for field employees:
 * Prevents the same employee from being logged in on 2 different devices simultaneously.
 */
async function checkAndClaimActiveSession(employeeId, deviceId, deviceName) {
  await ensureFaceAndSessionSchema();
  if (!employeeId) return null;

  const incomingDevId = String(deviceId || '').trim();
  const incomingDevName = String(deviceName || 'Mobile / Web Browser').trim().slice(0, 200);

  if (incomingDevId) {
    const { rows } = await db.query(
      `SELECT active_session_id, active_device_id, active_device_name, active_session_started_at
       FROM employees WHERE id = $1 LIMIT 1`,
      [employeeId]
    );
    const cur = rows[0];
    if (cur && cur.active_session_id && cur.active_device_id && cur.active_device_id !== incomingDevId) {
      const startedMs = cur.active_session_started_at ? new Date(cur.active_session_started_at).getTime() : 0;
      const ageDays = startedMs ? (Date.now() - startedMs) / (1000 * 60 * 60 * 24) : 0;
      if (ageDays < 365) {
        // Record (or refresh) pending device-change request so Admin sees it and can approve in Device & Face Approvals
        try {
          const empInfo = await db.query(`SELECT company_id, branch_id FROM employees WHERE id = $1 LIMIT 1`, [employeeId]);
          const ei = empInfo.rows[0] || {};
          const existing = await db.query(
            `SELECT id FROM work_area_device_alerts
             WHERE employee_id = $1 AND new_device_id = $2 AND status = 'unreviewed'
             ORDER BY created_at DESC LIMIT 1`,
            [employeeId, incomingDevId]
          );
          if (existing.rows[0]) {
            await db.query(
              `UPDATE work_area_device_alerts
               SET previous_device_id = $1,
                   previous_device_name = $2,
                   new_device_name = $3,
                   created_at = CURRENT_TIMESTAMP
               WHERE id = $4`,
              [cur.active_device_id, cur.active_device_name, incomingDevName, existing.rows[0].id]
            );
          } else {
            await db.query(
              `INSERT INTO work_area_device_alerts
                 (employee_id, company_id, branch_id, previous_device_id, previous_device_name,
                  new_device_id, new_device_name, status)
               VALUES ($1,$2,$3,$4,$5,$6,$7,'unreviewed')`,
              [employeeId, ei.company_id || null, ei.branch_id || null, cur.active_device_id, cur.active_device_name, incomingDevId, incomingDevName]
            );
          }
        } catch (alertErr) {
          console.warn('[DeviceAlert] Failed to record device-change request:', alertErr.message);
        }
        throw new AppError(
          `Your account is currently active on another device (${cur.active_device_name || 'Old Device'}). A device-change request has been sent to Admin for approval. Once Admin approves, you can log in on this new device.`,
          403
        );
      }
    }
  }

  const sessionId = crypto.randomUUID();
  await db.query(
    `UPDATE employees
     SET active_session_id = $2,
         active_device_id = COALESCE(NULLIF($3, ''), active_device_id),
         active_device_name = $4,
         active_session_started_at = NOW()
     WHERE id = $1`,
    [employeeId, sessionId, incomingDevId, incomingDevName]
  );
  return sessionId;
}

async function clearActiveSession(employeeId) {
  await ensureFaceAndSessionSchema();
  if (!employeeId) return;
  await db.query(
    `UPDATE employees
     SET active_session_id = NULL,
         active_device_id = NULL,
         active_device_name = NULL,
         active_session_started_at = NULL
     WHERE id = $1`,
    [employeeId]
  );
}

module.exports = {
  ensureFaceAndSessionSchema,
  logFaceAttempt,
  checkAndClaimActiveSession,
  clearActiveSession,
};
