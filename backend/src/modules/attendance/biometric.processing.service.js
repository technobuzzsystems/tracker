const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const attendancePolicyService = require('./attendance_policy.service');

// Helper to convert HH:MM:SS to decimal hours
const timeToDecimal = (timeStr) => {
  if (!timeStr) return 0;
  const parts = timeStr.split(':');
  const hours = parseInt(parts[0], 10) || 0;
  const minutes = parseInt(parts[1], 10) || 0;
  const seconds = parseInt(parts[2] || '0', 10) || 0;
  return hours + (minutes / 60) + (seconds / 3600);
};

// Helper to convert decimal hours back to minutes (for grace period checks)
const decimalToMinutes = (dec) => dec * 60;

// Main processing function for a session
exports.processSession = async (importSessionId, userId) => {
  const client = await db.pool.connect();
  let results = { employeesProcessed: 0, attendanceRecordsCreated: 0, attendanceRecordsUpdated: 0, warnings: [] };

  try {
    await client.query('BEGIN');

    // 1. Lock the session
    const sessionRes = await client.query(`
      SELECT * FROM biometric_import_sessions 
      WHERE id = $1 FOR UPDATE
    `, [importSessionId]);

    if (sessionRes.rows.length === 0) {
      throw new AppError('Import session not found', 404);
    }
    const session = sessionRes.rows[0];

    if (session.status !== 'completed') {
      throw new AppError('Cannot process an unconfirmed import session', 400);
    }
    if (session.processing_status === 'completed') {
      throw new AppError('This session has already been processed', 400);
    }

    // 2. Fetch all punch logs for this session
    const punchesRes = await client.query(`
      SELECT *, punch_date::text AS punch_date_str FROM biometric_punch_logs
      WHERE import_session_id = $1
      ORDER BY employee_id, punch_date, punch_time ASC
    `, [importSessionId]);

    const punches = punchesRes.rows;
    if (punches.length === 0) {
      // Just mark session completed if empty (e.g., all rows were intentionally blank to signify absence)
      await client.query(`
        UPDATE biometric_import_sessions
        SET processing_status = 'completed', processed_at = CURRENT_TIMESTAMP
        WHERE id = $1
      `, [importSessionId]);
      await client.query('COMMIT');
      return results;
    }

    // 3. Get Policy
    const policy = await attendancePolicyService.getCurrentPolicy();
    const standardHours = Number(policy.standard_hours_per_day) || 8.0;
    const halfDayThreshold = Number(policy.half_day_threshold_hours) || 4.0;
    const absentThreshold = Number(policy.absent_threshold_hours) || 0.0;
    const gracePeriodMinutes = Number(policy.grace_period_minutes) || 15;
    const earlyExitGraceMinutes = Number(policy.early_exit_grace_minutes) || 0;
    const overtimeThresholdMinutes = Number(policy.overtime_threshold_minutes) || 0;
    const weeklyOffDays = policy.weekly_off_days || [0, 6];
    const shiftStartTimeDec = timeToDecimal(policy.shift_start_time || '09:00:00');
    const shiftEndTimeDec = timeToDecimal(policy.shift_end_time || '18:00:00');

    // 4. Group by employee and date
    const groups = {}; // key: employee_id_punch_date
    punches.forEach(p => {
      const dateStr = p.punch_date_str; // Format as YYYY-MM-DD safely from pg text cast
      const key = `${p.employee_id}_${dateStr}`;
      if (!groups[key]) {
        groups[key] = { employee_id: p.employee_id, date: dateStr, logs: [] };
      }
      groups[key].logs.push(p);
    });

    results.employeesProcessed = new Set(punches.map(p => p.employee_id)).size;

    // 5. Process each group
    for (const key in groups) {
      const group = groups[key];
      const logs = group.logs;
      
      let totalWorkHours = 0;
      let firstIn = null;
      let lastOut = null;
      let currentInTime = null;

      // Pairing logic
      for (let i = 0; i < logs.length; i++) {
        const log = logs[i];
        if (!log.punch_time) continue; // Skip NULL punches (intentional blanks)

        if (log.punch_type === 'IN') {
          if (currentInTime === null) {
            currentInTime = log.punch_time;
            if (firstIn === null) firstIn = log.punch_time;
          } else {
            results.warnings.push(`Employee ${log.employee_id} on ${group.date}: Multiple IN punches without an OUT. Keeping earliest IN.`);
          }
        } else if (log.punch_type === 'OUT') {
          if (currentInTime !== null) {
            const outTime = log.punch_time;
            lastOut = outTime;
            
            const inDec = timeToDecimal(currentInTime);
            const outDec = timeToDecimal(outTime);
            
            if (outDec >= inDec) {
               totalWorkHours += (outDec - inDec);
            } else {
               // Handles simple night shift crossing midnight (best effort without span days)
               totalWorkHours += (outDec + 24 - inDec); 
            }
            currentInTime = null; // Reset for next session
          } else {
             results.warnings.push(`Employee ${log.employee_id} on ${group.date}: OUT punch without prior IN. Ignoring OUT.`);
             if (firstIn === null && lastOut === null) lastOut = log.punch_time;
          }
        }
      }

      if (currentInTime !== null) {
         results.warnings.push(`Employee ${group.employee_id} on ${group.date}: Missing final OUT punch. Time since last IN is discarded.`);
      }

      // 6. Apply Policies
      const punchDateObj = new Date(group.date);
      const isWeeklyOff = weeklyOffDays.includes(punchDateObj.getDay());

      let status = 'absent';
      if (isWeeklyOff) {
        // Employee worked on a Weekly Off day.
        // Status is ALWAYS 'weekly_off' regardless of hours worked.
        // Work hours and OT are still captured correctly above.
        // Payroll ignores this status (no LOP). Monthly Summary tracks hours separately.
        status = 'weekly_off';
      } else {
        if (totalWorkHours >= standardHours) {
          status = 'present';
        } else if (totalWorkHours >= halfDayThreshold) {
          status = 'half_day';
        } else if (totalWorkHours <= absentThreshold) {
          status = 'absent';
        }
      }

      let overtimeHours = 0;
      if (isWeeklyOff) {
        // Entire work done on a Weekly Off is Overtime
        overtimeHours = totalWorkHours;
      } else if (totalWorkHours > standardHours) {
        const rawOt = totalWorkHours - standardHours;
        if ((rawOt * 60) >= overtimeThresholdMinutes) {
          overtimeHours = rawOt;
        }
      }

      // Late Arrival & Early Exit Checks
      let isLate = false;
      let isEarlyExit = false;

      if (firstIn) {
        const firstInDec = timeToDecimal(firstIn);
        if (decimalToMinutes(firstInDec) > decimalToMinutes(shiftStartTimeDec) + gracePeriodMinutes) {
          isLate = true;
        }
      }

      if (lastOut) {
        const lastOutDec = timeToDecimal(lastOut);
        if (decimalToMinutes(lastOutDec) < (decimalToMinutes(shiftEndTimeDec) - earlyExitGraceMinutes)) {
          isEarlyExit = true;
        }
      }

      // Round to 2 decimals
      totalWorkHours = Math.round(totalWorkHours * 100) / 100;
      overtimeHours = Math.round(overtimeHours * 100) / 100;

      // Remarks formatting
      let remarksArr = [];
      remarksArr.push(`Biometric processed: ${logs.length} punches.`);
      if (isLate) remarksArr.push('Late Arrival');
      if (isEarlyExit) remarksArr.push('Early Exit');
      const finalRemarks = remarksArr.join(' | ');

      // 7. Upsert into Attendance table (Strictly isolated to Attendance)
      // Fetch employee's company and branch
      const empRes = await client.query('SELECT company_id, branch_id FROM employees WHERE id = $1', [group.employee_id]);
      const empCompanyId = empRes.rows[0]?.company_id || null;
      const empBranchId = empRes.rows[0]?.branch_id || null;

      const upsertQuery = `
        INSERT INTO attendance (
          employee_id, date, status, check_in, check_out,
          work_hours, overtime_hours, remarks, created_by, updated_by,
          company_id, branch_id
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9, $10, $11)
        ON CONFLICT (employee_id, date) DO UPDATE SET
          status = EXCLUDED.status,
          check_in = EXCLUDED.check_in,
          check_out = EXCLUDED.check_out,
          work_hours = EXCLUDED.work_hours,
          overtime_hours = EXCLUDED.overtime_hours,
          remarks = EXCLUDED.remarks,
          updated_by = EXCLUDED.updated_by,
          company_id = EXCLUDED.company_id,
          branch_id = EXCLUDED.branch_id,
          updated_at = CURRENT_TIMESTAMP,
          deleted_at = NULL
        RETURNING (xmax = 0) AS inserted
      `;
      
      const res = await client.query(upsertQuery, [
        group.employee_id, group.date, status, firstIn, lastOut,
        totalWorkHours, overtimeHours, finalRemarks, userId,
        empCompanyId, empBranchId
      ]);

      if (res.rows[0].inserted) {
        results.attendanceRecordsCreated++;
      } else {
        results.attendanceRecordsUpdated++;
      }
    }

    // 8. Update Session
    await client.query(`
      UPDATE biometric_import_sessions
      SET processing_status = 'completed', processed_at = CURRENT_TIMESTAMP
      WHERE id = $1
    `, [importSessionId]);

    await client.query('COMMIT');
    return results;

  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};
