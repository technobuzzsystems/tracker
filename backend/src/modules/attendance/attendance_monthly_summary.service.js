const db = require('../../config/database');
const attendancePolicyService = require('./attendance_policy.service');

/**
 * Phase 4 – Monthly Attendance Verification Service
 *
 * Aggregates attendance, leave, holiday, and policy data into a per-employee
 * monthly summary row. Strictly read-only — does not modify any table or touch
 * Payroll, Leave, or other modules.
 *
 * Attendance Status logic:
 *   "Missing Attendance"      → missing_days > 0
 *   "Attendance Needs Review" → all days accounted, but late arrivals or early exits present
 *   "Verified"                → all days accounted and no punctuality issues
 *
 * Reconciliation check:
 *   Present + HalfDay + PaidLeave + UnpaidLeave + Absent + WeeklyOff + Holiday
 *   must equal total calendar days in the month.
 */

// Return array of YYYY-MM-DD strings for every calendar day in the month
const formatDateStr = (d) => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getCalendarDays = (year, month) => {
  const days = [];
  const daysInMonth = new Date(year, month, 0).getDate();
  for (let d = 1; d <= daysInMonth; d++) {
    const mm = String(month).padStart(2, '0');
    const dd = String(d).padStart(2, '0');
    days.push(`${year}-${mm}-${dd}`);
  }
  return days;
};

/**
 * Core business logic extracted for Payroll Processing reuse.
 * Processes attendance purely mathematically without UI pagination.
 */
const integrity = require('../fieldOperations/integrity');
exports.getRawAttendanceData = async (month, year, employees,companyId) => {
  await integrity.ensure();
  const monthInt  = parseInt(month, 10);
  const yearInt   = parseInt(year, 10);
  
  // 1. Load policy (weekly off days)
  const policy = await attendancePolicyService.getCurrentPolicy(companyId);
  const weeklyOffDays = policy.weekly_off_days || [0, 6];

  // 2. Build calendar info
  const calendarDays = getCalendarDays(yearInt, monthInt);
  const monthStr     = String(monthInt).padStart(2, '0');
  const startDate    = `${yearInt}-${monthStr}-01`;
  const endDate      = `${yearInt}-${monthStr}-${String(new Date(yearInt, monthInt, 0).getDate()).padStart(2, '0')}`;

  // 3. Fetch holidays for this month
  const holidaysRes = await db.query(
    `SELECT holiday_date::text AS holiday_date FROM holidays
     WHERE deleted_at IS NULL
       AND (
         (holiday_date >= $1 AND holiday_date <= $2)
         OR (is_recurring = true
             AND EXTRACT(MONTH FROM holiday_date) = $3
             AND EXTRACT(DAY FROM holiday_date) BETWEEN 1 AND $4)
       )`,
    [startDate, endDate, monthInt, new Date(yearInt, monthInt, 0).getDate()]
  );
  const holidaySet = new Set(holidaysRes.rows.map(r => yearInt + r.holiday_date.substring(4,10)));

  // 4. Precompute dates by type
  const weeklyOffDates = new Set(
    calendarDays.filter(d => weeklyOffDays.includes(new Date(d + 'T00:00:00').getDay()))
  );
  const totalWeeklyOffDays = weeklyOffDates.size;
  const totalHolidayDays   = [...holidaySet].filter(d => !weeklyOffDates.has(d)).length;
  const totalWorkingDays   = calendarDays.length - totalWeeklyOffDays - totalHolidayDays;
  const totalCalendarDays  = calendarDays.length;

  // Build set of non-working calendar days (weekly off + holidays)
  const nonWorkingDates = new Set([...weeklyOffDates, ...holidaySet]);

  if (!employees || employees.length === 0) {
    return {
      summary: [],
      meta: { totalWorkingDays, totalWeeklyOffDays, totalHolidayDays, totalCalendarDays, lastProcessingTime: null }
    };
  }

  const employeeIds = employees.map(e => e.id);
  const {rows:starts}=await db.query('SELECT id,coalesce(joining_date,hire_date)::date::text AS day FROM employees WHERE id=ANY($1)',[employeeIds]);
  const joined=new Map(starts.map(s=>[s.id,s.day]));

  // Fetch last processing time
  const lastProcessingRes = await db.query(
    `SELECT MAX(updated_at)::text AS last_processing_time
     FROM attendance
     WHERE date >= $1 AND date <= $2`,
    [startDate, endDate]
  );
  const lastProcessingTime = lastProcessingRes.rows[0]?.last_processing_time || null;

  // 5. Fetch attendance records
  const attRes = await db.query(
    `SELECT employee_id, date::text AS date, status, check_in, check_out, field_state, work_hours, COALESCE(ot_approved_hours, 0) as overtime_hours, remarks, is_reviewed
     FROM attendance
     WHERE deleted_at IS NULL
       AND date >= $1 AND date <= $2
       AND employee_id = ANY($3)`,
    [startDate, endDate, employeeIds]
  );
  const attByEmp = {};
  attRes.rows.forEach(r => {
    if (!attByEmp[r.employee_id]) attByEmp[r.employee_id] = [];
    attByEmp[r.employee_id].push(r);
  });

  // 6. Fetch approved leave requests
  const leaveRes = await db.query(
    `SELECT lr.employee_id, lr.from_date::text AS from_date, lr.to_date::text AS to_date,
            lt.is_paid
     FROM leave_requests lr
     JOIN leave_types lt ON lr.leave_type_id = lt.id AND lt.deleted_at IS NULL
     WHERE lr.deleted_at IS NULL
       AND lr.status = 'approved'
       AND lr.employee_id = ANY($1)
       AND lr.from_date <= $2
       AND lr.to_date >= $3`,
    [employeeIds, endDate, startDate]
  );

  const paidLeaveDatesByEmp   = {};
  const unpaidLeaveDatesByEmp = {};
  leaveRes.rows.forEach(lr => {
    const eid = lr.employee_id;
    if (!paidLeaveDatesByEmp[eid])   paidLeaveDatesByEmp[eid]   = new Set();
    if (!unpaidLeaveDatesByEmp[eid]) unpaidLeaveDatesByEmp[eid] = new Set();

    const from = new Date(Math.max(new Date(lr.from_date), new Date(startDate)));
    const to   = new Date(Math.min(new Date(lr.to_date),   new Date(endDate)));
    for (let d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) {
      const ds = formatDateStr(d);
      if (lr.is_paid) paidLeaveDatesByEmp[eid].add(ds);
      else            unpaidLeaveDatesByEmp[eid].add(ds);
    }
  });

  // 7. Compute summary per employee
  const summary = employees.map(emp => {
    const firstDay=joined.get(emp.id)||startDate;
    const beforeJoining=calendarDays.filter(d=>d<firstDay && !nonWorkingDates.has(d)).length;
    const records=(attByEmp[emp.id]||[]).filter(r=>r.date>=firstDay);
    const paidLeaveDates = paidLeaveDatesByEmp[emp.id]   || new Set();
    const lopLeaveDates  = unpaidLeaveDatesByEmp[emp.id] || new Set();

    // Build set of dates that have a record
    const recordedDates = new Set(records.map(r => r.date.substring(0, 10)));

    let presentDays    = 0;
    let absentDays     = 0;
    let halfDays       = 0;
    let paidLeaveDays  = 0;
    let unpaidLeaveDays= 0;
    let totalWorkHrs   = 0;
    let totalOtHrs     = 0;
    let lateCount      = 0;
    let earlyExitCount = 0;
    let weekendWorkedDays = 0;
    let halfDayLopContribution = 0;
    const stdHrs = policy.standard_hours_per_day || 8;

    // 1. Account for approved leaves first
    calendarDays.forEach(d => {
      if (d>=firstDay && !nonWorkingDates.has(d)) {
        if (paidLeaveDates.has(d)) {
          paidLeaveDays++;
          recordedDates.add(d); // mark as accounted
        } else if (lopLeaveDates.has(d)) {
          unpaidLeaveDays++;
          recordedDates.add(d); // mark as accounted
        }
      }
    });


    // 2. Process attendance records
    let unresolved=0;
    records.forEach(r => {
      if ((r.field_state && !integrity.finalStates.includes(r.field_state)) ||
          (!r.field_state && r.check_in && !r.check_out && !r.is_reviewed)) {
        unresolved++;
        return;
      }
      totalWorkHrs += parseFloat(r.work_hours) || 0;
      totalOtHrs   += parseFloat(r.overtime_hours) || 0;
      
      const ds = r.date.substring(0, 10);
      
      if (!nonWorkingDates.has(ds)) {
        if (r.remarks && r.remarks.includes('Late Arrival') && !r.is_reviewed) lateCount++;
        if (r.remarks && r.remarks.includes('Early Exit') && !r.is_reviewed)   earlyExitCount++;
        
        // If it's already an approved leave day, we skip counting it as present/absent
        if (!paidLeaveDates.has(ds) && !lopLeaveDates.has(ds)) {
          
          switch (r.status) {
            case 'present':  presentDays++; break;
            case 'absent':   absentDays++;  break;
            case 'half_day': 
              const actualWorkHrs = parseFloat(r.work_hours) || 0;
              if (r.field_state !== 'half_day' && actualWorkHrs < (stdHrs / 2)) {
                absentDays++; // Considered fully absent if worked less than half day
              } else {
                halfDays++;
                halfDayLopContribution += 0.5;
              }
              break;
            case 'on_leave': 
              // Fallback: manually marked on_leave in attendance but no approved request
              unpaidLeaveDays++;
              break;
          }
        }
      } else {
        if (r.status === 'weekly_off' && (parseFloat(r.work_hours) || 0) > 0) {
          weekendWorkedDays++;
        }
      }
    });

    // Unaccounted working days (no attendance record and not a non-working day)
    const unaccountedDays = calendarDays.filter(d =>
      d>=firstDay && !recordedDates.has(d) && !nonWorkingDates.has(d)
    ).length;

    const accountedWorkingDays = presentDays + halfDays + paidLeaveDays + unpaidLeaveDays + absentDays;
    const missingDays = totalWorkingDays - beforeJoining - accountedWorkingDays;

    // Reconciliation: all calendar days must sum to total
    const accountedTotal = beforeJoining + accountedWorkingDays + totalWeeklyOffDays + totalHolidayDays;
    const isReconciled = accountedTotal === totalCalendarDays;

    // Attendance Status
    let attendanceStatus;
    if (unresolved>0) {
      attendanceStatus = 'Attendance Needs Review';
    } else if (missingDays !== 0 || unaccountedDays > 0) {
      attendanceStatus = 'Missing Attendance';
    } else if (lateCount > 0 || earlyExitCount > 0) {
      attendanceStatus = 'Attendance Needs Review';
    } else {
      attendanceStatus = 'Verified';
    }

    // 3. Apply Paid Leaves based on company policy
    // Users expect the first N absences/leaves to be paid, regardless of the leave type requested
    const maxPaid = policy.max_paid_leaves || 0;
    const totalAbsencesAndLeaves = absentDays + halfDayLopContribution + paidLeaveDays + unpaidLeaveDays;
    
    let allocatedPaid = 0;
    if (maxPaid > 0) {
      allocatedPaid = Math.min(totalAbsencesAndLeaves, maxPaid);
    }
    
    const lop_days = totalAbsencesAndLeaves - allocatedPaid;
    const payable_days = Math.max(0,totalWorkingDays - beforeJoining - lop_days);
    
    const finalPaidLeaveDays = allocatedPaid;
    const finalUnpaidLeaveDays = lop_days;

    return {
      employee_id:       emp.id,
      employee_code:     emp.employee_code,
      first_name:        emp.first_name,
      last_name:         emp.last_name,
      department_name:   emp.department_name || '—',
      month:             monthInt,
      year:              yearInt,
      working_days:      totalWorkingDays,
      present_days:      presentDays,
      absent_days:       absentDays,
      half_days:         halfDays,
      paid_leave_days:   finalPaidLeaveDays,
      unpaid_leave_days: finalUnpaidLeaveDays,
      weekend_worked_days: weekendWorkedDays,
      weekly_off_days:   totalWeeklyOffDays,
      holiday_days:      totalHolidayDays,
      lop_days:          lop_days,
      payable_days:      payable_days,
      total_work_hours:  Math.round(totalWorkHrs * 100) / 100,
      total_ot_hours:    Math.round(totalOtHrs * 100) / 100,
      late_count:        lateCount,
      early_exit_count:  earlyExitCount,
      attendance_status: attendanceStatus,
      pending_reviews: unresolved,
      is_reconciled:     isReconciled,
      unaccounted_days:  unaccountedDays,
      accounted_working_days: accountedWorkingDays,
      missing_days:      missingDays
    };
  });

  return { summary, meta: { totalWorkingDays, totalWeeklyOffDays, totalHolidayDays, totalCalendarDays, otRateMultiplier: policy.ot_rate_multiplier || 1, standardHoursPerDay: policy.standard_hours_per_day || 8 } };
};

exports.getMonthlySummary = async (query,{company,supervisor}) => {
  const {
    month,
    year,
    employeeId,
    departmentId,
    page = 1,
    limit = 20
  } = query;

  if (!month || !year) {
    throw new Error('month and year are required');
  }

  const monthInt  = parseInt(month, 10);
  const yearInt   = parseInt(year, 10);
  const pageInt   = parseInt(page, 10);
  const limitInt  = parseInt(limit, 10);
  const offset    = (pageInt - 1) * limitInt;
  
  const monthStr     = String(monthInt).padStart(2, '0');
  const startDate    = `${yearInt}-${monthStr}-01`;
  const endDate      = `${yearInt}-${monthStr}-${String(new Date(yearInt, monthInt, 0).getDate()).padStart(2, '0')}`;

  // Build employee filter
  const empConditions = ['e.deleted_at IS NULL', 'e.status = $1'];
  const empValues = ['active', startDate, endDate];
  let p = 4; // since $1=active, $2=startDate, $3=endDate

  if (company) { empConditions.push('e.company_id=$'+p++); empValues.push(company); }
  if (supervisor) { empConditions.push('e.created_by=$'+p++); empValues.push(supervisor); }
  // Include employees with no records so payroll exceptions can be located.
  empConditions.push('COALESCE(e.joining_date,e.hire_date) <= $3::date AND $2::date <= $3::date');

  if (employeeId) { empConditions.push(`e.id = $${p++}`); empValues.push(employeeId); }
  if (departmentId) { empConditions.push(`e.department_id = $${p++}`); empValues.push(departmentId); }

  const empWhere = empConditions.join(' AND ');

  const countRes = await db.query(
    `SELECT COUNT(*) AS total FROM employees e WHERE ${empWhere}`,
    empValues
  );
  const total = parseInt(countRes.rows[0].total, 10);

  const empRes = await db.query(
    `SELECT e.id, e.employee_code, e.first_name, e.last_name, e.department_id,
            d.name AS department_name
     FROM employees e
     LEFT JOIN departments d ON e.department_id = d.id
     WHERE ${empWhere}
     ORDER BY e.employee_code ASC
     LIMIT $${p} OFFSET $${p + 1}`,
    [...empValues, limitInt, offset]
  );
  const employees = empRes.rows;

  // Delegate to the shared core logic
  const rawData = await exports.getRawAttendanceData(month, year, employees,company);

  return {
    summary: rawData.summary,
    meta: rawData.meta,
    pagination: { page: pageInt, limit: limitInt, total, totalPages: Math.ceil(total / limitInt) }
  };
};

// ─── Daily Detail for View Details dialog ────────────────────────────────────
exports.getEmployeeDailyDetail = async (employeeId, month, year,{company,supervisor}) => {
  const monthInt = parseInt(month, 10);
  const yearInt  = parseInt(year, 10);
  const monthStr = String(monthInt).padStart(2, '0');
  const daysInMonth = new Date(yearInt, monthInt, 0).getDate();
  const startDate = `${yearInt}-${monthStr}-01`;
  const endDate   = `${yearInt}-${monthStr}-${String(daysInMonth).padStart(2, '0')}`;

  // Fetch employee info
  const empRes = await db.query(
    `SELECT e.id, e.employee_code, e.first_name, e.last_name,e.company_id,
            d.name AS department_name
     FROM employees e
     LEFT JOIN departments d ON e.department_id = d.id
     WHERE e.id = $1 AND e.deleted_at IS NULL AND ($2::uuid IS NULL OR e.company_id=$2) AND ($3::uuid IS NULL OR e.created_by=$3)`,
    [employeeId,company,supervisor]
  );
  if (empRes.rows.length === 0) throw new Error('Employee not found');
  const emp = empRes.rows[0];

  // Delegate summary computation to unified engine
  const rawData = await exports.getRawAttendanceData(monthInt, yearInt, [emp],emp.company_id);
  const empSummary = rawData.summary[0] || {};

  // Fetch policy for weekly off
  const policy = await attendancePolicyService.getCurrentPolicy(emp.company_id);
  const weeklyOffDays = policy.weekly_off_days || [0, 6];

  // Fetch holidays
  const holidaysRes = await db.query(
    `SELECT holiday_date::text AS holiday_date FROM holidays
     WHERE deleted_at IS NULL
       AND (
         (holiday_date >= $1 AND holiday_date <= $2)
         OR (is_recurring = true
             AND EXTRACT(MONTH FROM holiday_date) = $3
             AND EXTRACT(DAY FROM holiday_date) BETWEEN 1 AND $4)
       )`,
    [startDate, endDate, monthInt, daysInMonth]
  );
  const holidaySet = new Set(holidaysRes.rows.map(r => r.holiday_date.substring(0, 10)));

  // Fetch approved leaves with paid status
  const leaveRes = await db.query(
    `SELECT lr.from_date::text AS from_date, lr.to_date::text AS to_date, lt.is_paid
     FROM leave_requests lr
     JOIN leave_types lt ON lr.leave_type_id = lt.id AND lt.deleted_at IS NULL
     WHERE lr.employee_id = $1 AND lr.status = 'approved' AND lr.deleted_at IS NULL
       AND lr.from_date <= $2 AND lr.to_date >= $3`,
    [employeeId, endDate, startDate]
  );
  const paidLeaveDates   = new Set();
  const unpaidLeaveDates = new Set();
  leaveRes.rows.forEach(lr => {
    const from = new Date(Math.max(new Date(lr.from_date), new Date(startDate)));
    const to   = new Date(Math.min(new Date(lr.to_date),   new Date(endDate)));
    for (let d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) {
      const ds = formatDateStr(d);
      if (lr.is_paid) paidLeaveDates.add(ds);
      else            unpaidLeaveDates.add(ds);
    }
  });

  // Fetch raw attendance records
  const attRes = await db.query(
    `SELECT date::text AS date, status, field_state, check_in, check_out,
            work_hours, COALESCE(ot_approved_hours, 0) as overtime_hours, remarks, is_reviewed
     FROM attendance
     WHERE employee_id = $1
       AND deleted_at IS NULL
       AND date >= $2 AND date <= $3
     ORDER BY date ASC`,
    [employeeId, startDate, endDate]
  );
  const attMap = new Map();
  attRes.rows.forEach(r => attMap.set(r.date.substring(0, 10), r));

  // Build full daily records for every calendar day
  const fullRecords = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const ds = `${yearInt}-${monthStr}-${String(d).padStart(2, '0')}`;
    const dateObj = new Date(ds + 'T00:00:00');
    const isWeeklyOff = weeklyOffDays.includes(dateObj.getDay());
    const isHoliday   = holidaySet.has(ds);
    const isPaidLeave = paidLeaveDates.has(ds);
    const isUnpaid    = unpaidLeaveDates.has(ds);
    const isApprovedLeave = isPaidLeave || isUnpaid;

    const raw = attMap.get(ds);

    if (raw) {
      let status = raw.field_state && (!integrity.finalStates.includes(raw.field_state) || raw.field_state==='on_duty') ? raw.field_state : raw.status;
      let remarks = raw.remarks;

      if (isApprovedLeave && (status === 'absent' || status === 'on_leave' || !status)) {
        status  = 'on_leave';
        remarks = `Approved Leave (${isPaidLeave ? 'Paid' : 'Unpaid'})`;
      }

      fullRecords.push({
        date: ds,
        status,
        check_in: raw.check_in,
        check_out: raw.check_out,
        work_hours: raw.work_hours,
        overtime_hours: raw.overtime_hours,
        remarks
      });
    } else {
      if (isApprovedLeave) {
        fullRecords.push({
          date: ds,
          status: 'on_leave',
          check_in: null,
          check_out: null,
          work_hours: null,
          overtime_hours: null,
          remarks: `Approved Leave (${isPaidLeave ? 'Paid' : 'Unpaid'})`
        });
      } else if (isWeeklyOff) {
        fullRecords.push({
          date: ds,
          status: 'weekly_off',
          check_in: null,
          check_out: null,
          work_hours: null,
          overtime_hours: null,
          remarks: 'Weekly Off'
        });
      } else if (isHoliday) {
        fullRecords.push({
          date: ds,
          status: 'holiday',
          check_in: null,
          check_out: null,
          work_hours: null,
          overtime_hours: null,
          remarks: 'Holiday'
        });
      } else {
        fullRecords.push({
          date: ds,
          status: 'missing',
          check_in: null,
          check_out: null,
          work_hours: null,
          overtime_hours: null,
          remarks: 'Missing Attendance'
        });
      }
    }
  }

  fullRecords.sort((a, b) => new Date(a.date) - new Date(b.date));

  return {
    employee: emp,
    month: monthInt,
    year: yearInt,
    records: fullRecords,
    totals: {
      present_days:     empSummary.present_days     || 0,
      absent_days:      empSummary.absent_days      || 0,
      half_days:        empSummary.half_days        || 0,
      on_leave_days:    (empSummary.paid_leave_days || 0) + (empSummary.unpaid_leave_days || 0),
      paid_leave_days:  empSummary.paid_leave_days  || 0,
      unpaid_leave_days:empSummary.unpaid_leave_days|| 0,
      total_work_hours: empSummary.total_work_hours || 0,
      total_ot_hours:   empSummary.total_ot_hours   || 0,
      late_count:       empSummary.late_count       || 0,
      early_exit_count: empSummary.early_exit_count || 0
    }
  };
};
