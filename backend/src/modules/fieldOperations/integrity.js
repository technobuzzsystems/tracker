const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const moment = require('moment-timezone');
const { isSuperAdmin, isTrackerAdmin, isCompanyAdmin, isBranchAdmin } = require('../../utils/roleUtils');
const TZ = process.env.TZ || 'Asia/Kolkata';
const minute = 60000;

// Each shift keeps its starting policy, including when an administrator changes settings mid-shift.
const fields = {
  pingSeconds: ['GPS interval (seconds)', 25, 15, 60],
  tolerance: ['Path tolerance (metres)', 20, 5, 500],
  accuracy: ['Maximum GPS error (metres)', 100, 10, 300],
  gapSeconds: ['Maximum time between fixes (seconds)', 75, 30, 180],
  warn: ['Offline warning (minutes)', 5, 1, 60],
  repeat: ['Repeat reminder (minutes)', 15, 1, 120],
  escalate: ['Notify supervisor after (minutes)', 20, 1, 180],
  review: ['Cumulative unverified time for review (minutes)', 30, 1, 480],
  exit: ['Confirm route exit after (minutes)', 2, 1, 30],
  reason: ['Request explanation after (minutes outside)', 15, 1, 120],
  breakLimit: ['Authorized break allowance (minutes)', 30, 0, 180],
  paidBreak: ['Paid minutes within break allowance', 0, 0, 180],
  half: ['Half day (minutes)', 240, 1, 1080],
  full: ['Full day (minutes)', 450, 2, 1080],
  overtime: ['Overtime starts after (minutes)', 480, 2, 1080],
  maxShift: ['Missing punch-out after (hours)', 18, 4, 24],
};
const defaults = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v[1]]));
function validate(input) {
  const p = {};
  for (const [key, [label, , min, max]] of Object.entries(fields)) {
    const value = input?.[key];
    if (!Number.isInteger(value) || value < min || value > max)
      throw new AppError(`${label} must be between ${min} and ${max}.`, 400);
    p[key] = value;
  }
  if (
    p.warn > p.escalate ||
    p.escalate > p.review ||
    p.exit > p.reason ||
    p.gapSeconds < 2 * p.pingSeconds ||
    p.gapSeconds > p.warn * 60 ||
    p.paidBreak > p.breakLimit ||
    p.half >= p.full ||
    p.full > p.overtime ||
    p.overtime > p.maxShift * 60
  )
    throw new AppError(
      'Check warning → escalation → review, exit → explanation, break allowance and shift thresholds. GPS gap must allow two updates and fit within the warning time.',
      400,
    );
  return p;
}

let setup;
function ensure() {
  if (!setup)
    setup = installSchema().catch((error) => {
      setup = null;
      throw error;
    });
  return setup;
}

async function installSchema() {
  // Most production instances already have the migration. Serialize first startup across workers.
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(412630041)');
    const {
      rows: [schema],
    } = await client.query("SELECT to_regclass('field_integrity_policy') AS installed, to_regclass('tracking_route_history') AS route_history");
    if (!schema.installed) {
      const path = require('node:path').join(
        __dirname,
        '../../database/migrations/041_field_attendance_integrity.sql',
      );
      await client.query(await require('node:fs/promises').readFile(path, 'utf8'));
    }
    if (!schema.route_history) {
      const path = require('node:path').join(__dirname, '../../database/migrations/042_live_route_changes.sql');
      await client.query(await require('node:fs/promises').readFile(path, 'utf8'));
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function transaction(fn) {
  await ensure();
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    const value = await fn(client);
    await client.query('COMMIT');
    return value;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

const cache = new Map();
async function policy(companyId) {
  await ensure();
  const hit = cache.get(companyId);
  // Short cache only for new shifts. Open shifts always use their own copy.
  if (hit && Date.now() < hit.until) return hit.value;
  const { rows } = await db.query('SELECT settings FROM field_integrity_policy WHERE company_id=$1', [
    companyId,
  ]);
  const value = { ...defaults, ...rows[0]?.settings };
  cache.set(companyId, { value, until: Date.now() + 15000 });
  return value;
}
function admin(user) {
  return (
    isSuperAdmin(user.role) ||
    String(user.role).toUpperCase() === 'ADMIN' ||
    isCompanyAdmin(user.role) ||
    isTrackerAdmin(user.role) ||
    !!user.has_tracker_admin_access
  );
}
function scope(user, companyId) {
  if (!admin(user) && !isBranchAdmin(user.role)) throw new AppError('Supervisor access required.', 403);
  const company = isSuperAdmin(user.role) ? companyId : user.company_id;
  if (!company) throw new AppError('Choose a company.', 400);
  return [company, admin(user) ? null : user.id];
}
async function assertTeam(user, employeeId) {
  await ensure();
  const {
    rows: [e],
  } = await db.query(
    'SELECT id,company_id,created_by,user_id,branch_id FROM employees WHERE id=$1 AND deleted_at IS NULL',
    [employeeId],
  );
  if (!e) throw new AppError('Employee not found.', 404);
  const [company, sup] = scope(user, e.company_id);
  if (
    e.company_id !== company ||
    (sup && e.created_by !== sup) ||
    user.id === e.user_id ||
    user.employee_id === employeeId
  )
    throw new AppError('Choose another employee in your team.', 403);
  return e;
}
async function audit(client, companyId, id, user, action, reason, before, after) {
  await client.query(
    `INSERT INTO field_integrity_audit(company_id,attendance_id,actor,action,reason,previous,decision)
    VALUES($1,$2,$3,$4,$5,$6,$7)`,
    [companyId, id, user.id, action, reason, before, after],
  );
}
function snapshot(a) {
  if (!a) return null;
  return {
    state: a.field_state,
    status: a.status,
    checkIn: a.check_in,
    checkOut: a.check_out,
    hours: a.work_hours,
    overtime: a.overtime_hours,
    remarks: a.remarks,
    flags: a.field_flags,
    version: a.field_version,
  };
}
const finalStates = ['verified', 'approved', 'on_duty', 'half_day', 'absent'];
const statusFor = (minutes, p) => (minutes >= p.full ? 'present' : minutes >= p.half ? 'half_day' : 'absent');
const minutes = (ms) => Math.round(ms / 60000);
const ms = (t) => new Date(t).getTime();

// Build one non-overlapping timeline. Never extrapolate a fix across a blackout or between sessions.
function timeline(a, p, start, end, points, breaks, transfers, gaps) {
  const cuts = new Set([start, end]);
  const within = (n) => Math.min(end, Math.max(start, n));
  const periods = (rows, key) =>
    rows.map((r) => {
      const left = within(ms(r[key])),
        right = within(r.ended_at ? ms(r.ended_at) : end);
      cuts.add(left);
      cuts.add(right);
      return [left, right];
    });
  const unassigned = periods(gaps, 'effective_at').filter(([from,to]) => from < to);
  const rests = periods(breaks, 'started_at'),
    moves = periods(transfers, 'effective_at');
  const fixes = points.map((pt) => ({ ...pt, t: ms(pt.recorded_at) }));
  // A verified self punch supplies an endpoint only within the configured maximum GPS gap.
  if (points.length && a.field_started) {
    if (a.punch_method === 'face_self' && a.check_in_lat != null)
      fixes.unshift({ t: start, session_id: points[0].session_id, good: true, is_outside: false });
    if (a.check_out_lat != null && a.check_out)
      fixes.push({ t: end, session_id: points.at(-1).session_id, good: true, is_outside: false });
  }
  for (const fix of fixes) cuts.add(fix.t);
  const times = [...cuts].sort((x, y) => x - y);
  const totals = { inside: 0, outside: 0, break: 0, transfer: 0, unknown: 0 };
  const intervals = [];
  let n = -1,
    longestExit = 0,
    outsideRun = 0,
    delayed = 0;
  for (let k = 1; k < times.length; k++) {
    const from = times[k - 1],
      to = times[k],
      duration = to - from;
    while (n + 1 < fixes.length && fixes[n + 1].t <= from) n++;
    const left = fixes[n],
      right = fixes[n + 1];
    const covers = ([x, y]) => from >= x && to <= y;
    let type = 'unknown';
    if (rests.some(covers)) type = 'break';
    else if (unassigned.some(covers)) type = 'unknown';
    else if (moves.some(covers)) type = 'transfer';
    else if (
      left &&
      right &&
      left.session_id === right.session_id &&
      right.t - left.t <= p.gapSeconds * 1000 &&
      left.good &&
      right.good &&
      left.is_outside === right.is_outside
    ) {
      type = left.is_outside ? 'outside' : 'inside';
      if (left.is_delayed_sync || right.is_delayed_sync) delayed += duration;
    }
    totals[type] += duration;
    outsideRun = type === 'outside' ? outsideRun + duration : 0;
    longestExit = Math.max(longestExit, outsideRun);
    if (type !== 'inside') {
      const last = intervals.at(-1);
      if (last?.type === type && last.to === from) last.to = to;
      else intervals.push({ type, from, to });
    }
  }
  const flags = new Set(a.field_flags || []);
  if (unassigned.length) flags.add('Waiting for route assignment');
  const paidBreak = Math.min(totals.break, p.paidBreak * minute);
  const credited = totals.inside + totals.transfer + paidBreak;
  const unknown = totals.unknown;
  if (points.length < 2 || !points.some((f) => f.good)) flags.add('No usable GPS trail');
  if (unknown >= p.review * minute) flags.add('GPS gaps');
  if (unknown + totals.outside >= p.review * minute && !flags.has('GPS gaps'))
    flags.add('Cumulative unverified time');
  if (longestExit >= p.reason * minute || totals.outside >= p.review * minute) flags.add('Outside route');
  if (totals.break > p.breakLimit * minute || breaks.some((b) => !b.ended_at))
    flags.add('Break needs approval');
  if (
    delayed >= p.review * minute ||
    (delayed > 0 &&
      (statusFor(credited / minute, p) !== statusFor((credited - delayed) / minute, p) ||
        credited > p.overtime * minute))
  )
    flags.add('Delayed GPS evidence');
  if (transfers.some((t) => !t.ended_at)) flags.add('Open transfer');
  // Never let uncertain evidence alone reduce a day or overtime.
  const possible = credited + unknown + totals.outside;
  if (
    statusFor(credited / minute, p) !== statusFor(possible / minute, p) ||
    Math.floor(possible / minute) > Math.max(p.overtime, Math.floor(credited / minute))
  )
    flags.add('Unverified time affects pay');
  if (end - start >= p.maxShift * 3600000) flags.add('Shift limit reached');
  const creditMinutes = Math.floor(credited / minute);
  return {
    employeeId: a.employee_id,
    workDate: a.work_date,
    checkIn: a.check_in,
    checkOut: a.check_out,
    checkinMethod: a.verification_source,
    isManualCorrection: !!a.is_manual_correction,
    targetMinutes: p.full,
    elapsedMinutes: minutes(end - start),
    insideMinutes: minutes(totals.inside),
    outsideMinutes: minutes(totals.outside),
    breakMinutes: minutes(totals.break),
    paidBreakMinutes: minutes(paidBreak),
    transferMinutes: minutes(totals.transfer),
    unknownMinutes: minutes(unknown),
    creditMinutes,
    shortMinutes: Math.max(0, p.full - creditMinutes),
    overtimeMinutes: Math.max(0, creditMinutes - p.overtime),
    unverifiedHandoffMinutes:
      a.verification_source === 'supervisor_scan' ? minutes((fixes[0]?.t ?? end) - start) : 0,
    delayedSamplesCount: fixes.filter((f) => f.is_delayed_sync).length,
    totalSamplesCount: points.length,
    intervals,
    flags: [...flags],
    wageDeductionApplied: false,
    note: flags.size ? 'Supervisor review required' : 'GPS time calculated',
  };
}

async function summarize(client, a, until) {
  const p = a.field_policy || (await policy(a.company_id));
  const start = a.field_started
    ? ms(a.field_started)
    : moment.tz(a.work_date + ' ' + (a.check_in || '00:00:00'), TZ).valueOf();
  let end = until
    ? ms(until)
    : a.field_ended
      ? ms(a.field_ended)
      : a.check_out
        ? moment.tz(a.work_date + ' ' + a.check_out, TZ).valueOf()
        : Date.now();
  if (end < start && a.check_out) end += 86400000;
  end = Math.max(start, Math.min(end, start + p.maxShift * 3600000));
  const params = [a.employee_id, new Date(start), new Date(end)];
  const { rows: points } = await client.query(
    `SELECT l.session_id,l.recorded_at,l.is_outside,l.is_delayed_sync,
      (l.is_reliable AND l.accuracy BETWEEN 0 AND $4 AND l.device_id=s.device_id AND s.device_id IS NOT NULL) AS good
    FROM work_area_tracking_sessions s JOIN employee_location_logs l ON l.session_id=s.id
    WHERE s.employee_id=$1 AND s.started_at<=$3 AND COALESCE(s.stopped_at,$3)>=$2
      AND l.employee_id=$1 AND l.recorded_at BETWEEN GREATEST(s.started_at,$2) AND LEAST(COALESCE(s.stopped_at,$3),$3)
    ORDER BY l.recorded_at,l.id`,
    [...params, p.accuracy],
  );
  const { rows: breaks } = await client.query(
    `SELECT started_at,ended_at FROM employee_breaks
    WHERE employee_id=$1 AND started_at<$3 AND COALESCE(ended_at,$3)>$2 AND started_at>=$2`,
    params,
  );
  const { rows: transfers } = await client.query(
    `SELECT effective_at,ended_at FROM street_transfers
    WHERE employee_id=$1 AND effective_at<$3 AND COALESCE(ended_at,$3)>$2 AND authorized_by IS NOT NULL
      AND status IN ('active','completed') AND effective_at>=$2`,
    params,
  );
  const { rows: gaps } = await client.query(
    `SELECT effective_at, ended_at FROM (
      SELECT h.effective_at, jsonb_array_length(h.routes) AS route_count,
        lead(h.effective_at,1,coalesce(s.stopped_at,$3)) OVER (PARTITION BY h.session_id ORDER BY h.revision) AS ended_at
      FROM tracking_route_history h JOIN work_area_tracking_sessions s ON s.id=h.session_id
      WHERE s.employee_id=$1 AND s.started_at<=$3 AND coalesce(s.stopped_at,$3)>=$2
    ) changes WHERE route_count=0 AND effective_at<$3 AND ended_at>$2`,params,
  );
  return timeline(a, p, start, end, points, breaks, transfers, gaps);
}

async function activePolicy(emp) {
  await ensure();
  const {
    rows: [a],
  } = await db.query(
    `SELECT field_policy FROM attendance WHERE employee_id=$1 AND field_started IS NOT NULL AND field_state<>'incomplete'
    AND field_ended IS NULL AND deleted_at IS NULL ORDER BY date DESC LIMIT 1`,
    [emp.id],
  );
  return a?.field_policy || policy(emp.company_id);
}
async function flag(employeeId, reason) {
  await ensure();
  await db.query(
    `UPDATE attendance SET field_flags=array_append(field_flags,$2),field_version=field_version+1,
    updated_at=now(),
    field_state=CASE WHEN field_state IN ('active','tracking_pending') THEN 'pending_review' ELSE field_state END
    WHERE employee_id=$1 AND field_started IS NOT NULL AND field_ended IS NULL AND field_state<>'incomplete' AND NOT ($2=ANY(field_flags))`,
    [employeeId, reason],
  );
}
async function tracking(employeeId, sessionId, date) {
  await db.query(
    `UPDATE attendance_handoffs SET gps_started_at=now(),status='tracking_active',session_id=$2,
      unverified_minutes=greatest(0,round(extract(epoch FROM (now()-confirmed_at))/60))::int
      WHERE employee_id=$1 AND work_date=$3 AND status='tracking_pending'`,
    [employeeId, sessionId, date],
  );
  await db.query(
    `UPDATE attendance SET field_state='active',field_version=field_version+1
    WHERE employee_id=$1 AND date=$2 AND field_state='tracking_pending' AND field_ended IS NULL`,
    [employeeId, date],
  );
}
// Keep session → exit lock order consistent with GPS and route-change writes.
async function lockSessions(client, id, date) {
  await client.query(
    `SELECT id FROM work_area_tracking_sessions
     WHERE employee_id=$1 AND tracking_date=$2 AND status='active' ORDER BY id FOR UPDATE`,
    [id, date],
  );
}

async function closeSessions(client, id, date) {
  await client.query(
    `UPDATE attendance_handoffs SET status='completed' WHERE employee_id=$1 AND work_date=$2
    AND status IN ('tracking_pending','tracking_active')`,
    [id, date],
  );
  await client.query(
    `UPDATE employee_breaks SET ended_at=now(), duration_minutes=round(extract(epoch FROM (now()-started_at))/60)
    WHERE employee_id=$1 AND ended_at IS NULL AND session_id IN
    (SELECT id FROM work_area_tracking_sessions WHERE employee_id=$1 AND tracking_date=$2)`,
    [id, date],
  );
  await client.query(
    `UPDATE work_area_exits SET return_time=now(),duration_minutes=greatest(1,round(extract(epoch FROM (now()-exit_time))/60)),updated_at=now()
    WHERE employee_id=$1 AND return_time IS NULL AND session_id IN
    (SELECT id FROM work_area_tracking_sessions WHERE employee_id=$1 AND tracking_date=$2)`,
    [id, date],
  );
  await client.query(
    `UPDATE work_area_tracking_sessions SET status='stopped',stopped_at=now(),updated_at=now()
    WHERE employee_id=$1 AND tracking_date=$2 AND status='active'`,
    [id, date],
  );
  await client.query(
    `UPDATE street_transfers SET status='completed',ended_at=now()
    WHERE employee_id=$1 AND status='active' AND session_id IN
    (SELECT id FROM work_area_tracking_sessions WHERE employee_id=$1 AND tracking_date=$2)`,
    [id, date],
  );
}
async function checkout(emp, user, photo, lat, lng, address, noAssignment = false) {
  return transaction(async (c) => {
    const {
      rows: [a],
    } = await c.query(
      `SELECT attendance.*,date::text work_date,now() stamp FROM attendance
      WHERE employee_id=$1 AND field_started IS NOT NULL AND field_ended IS NULL AND check_out IS NULL
        AND deleted_at IS NULL AND field_state IN ('active','tracking_pending','pending_review','escalated')
      ORDER BY date DESC LIMIT 1 FOR UPDATE`,
      [emp.id],
    );
    if (!a) throw new AppError('No open shift. Ask your supervisor to review missing punches.', 409);
    if (!a.field_policy)
      throw new AppError('Attendance settings missing. Ask your supervisor for review.', 409);
    const p = a.field_policy;
    await lockSessions(c, emp.id, a.work_date);
    const summary = await summarize(
      c,
      { ...a, check_out_lat: lat, check_out: moment(a.stamp).tz(TZ).format('HH:mm:ss') },
      a.stamp,
    );
    const status = statusFor(summary.creditMinutes, p);
    if (noAssignment && !summary.flags.includes('Waiting for route assignment')) summary.flags.push('No route at checkout');
    if (status === 'absent') summary.flags.push('Confirm short shift');
    if (summary.flags.length) summary.note = 'Supervisor review required';
    const state =
      a.field_state === 'escalated'
        ? 'escalated'
        : summary.flags.length
          ? 'pending_review'
          : status === 'present'
            ? 'verified'
            : 'half_day';
    const pending = !finalStates.includes(state);
    await closeSessions(c, emp.id, a.work_date);
    const {
      rows: [result],
    } = await c.query(
      `UPDATE attendance SET field_state=$2,field_ended=now(),field_summary=$3,
      field_flags=$4,field_version=field_version+1,check_out=(now() AT TIME ZONE $5)::time,
      work_hours=$6,overtime_hours=$7,status=$8,check_out_photo=$9,check_out_lat=$10,check_out_lng=$11,
      check_out_address=$12,is_reviewed=$13,updated_by=$14,updated_at=now() WHERE id=$1 RETURNING *`,
      [
        a.id,
        state,
        summary,
        summary.flags,
        TZ,
        pending ? null : (summary.creditMinutes / 60).toFixed(2),
        pending ? 0 : (summary.overtimeMinutes / 60).toFixed(2),
        pending ? 'pending_review' : status,
        photo,
        lat,
        lng,
        address,
        !pending,
        emp.user_id || null,
      ],
    );
    return result;
  });
}

async function review(user, id, body) {
  const reason = String(body.reason || '').trim();
  if (!reason || reason.length > 1000) throw new AppError('Provide a reason (1–1000 characters).', 400);
  const {
    rows: [target],
  } = await db.query('SELECT employee_id FROM attendance WHERE id=$1', [id]);
  if (!target) throw new AppError('Shift not found.', 404);
  const emp = await assertTeam(user, target.employee_id);
  const action = body.action;
  return transaction(async (c) => {
    const {
      rows: [a],
    } = await c.query(
      `SELECT *,date::text work_date FROM attendance WHERE id=$1 AND employee_id=$2
      AND field_state IS NOT NULL AND deleted_at IS NULL FOR UPDATE`,
      [id, emp.id],
    );
    if (!a || body.version !== a.field_version)
      throw new AppError('Shift changed. Reload before reviewing.', 409);
    const locked = await c.query(
      `SELECT 1 FROM payslips p JOIN payroll_runs r ON p.payroll_run_id=r.id
      WHERE p.employee_id=$1 AND p.deleted_at IS NULL AND r.status='finalized' AND $2::date BETWEEN r.period_start AND r.period_end`,
      [emp.id, a.work_date],
    );
    if (locked.rowCount)
      throw new AppError('Payroll already finalized. Use the payroll correction process.', 409);
    if ((a.field_state === 'escalated' || finalStates.includes(a.field_state)) && !admin(user))
      throw new AppError('Admin decision required.', 403);
    let after;
    if (action === 'escalate') {
      if (a.field_state === 'escalated') throw new AppError('This shift is already escalated.', 409);
      if (finalStates.includes(a.field_state)) throw new AppError('Already resolved.', 409);
      ({
        rows: [after],
      } = await c.query(
        `UPDATE attendance SET field_state='escalated',field_version=field_version+1,updated_at=now()
        WHERE id=$1 RETURNING *`,
        [id],
      ));
    } else {
      const p = a.field_policy;
      const amount = body.minutes;
      if (!Number.isInteger(amount) || amount < 0 || amount > p.maxShift * 60)
        throw new AppError('Enter valid approved minutes.', 400);
      if (!['approve', 'on_duty', 'half_day', 'absent'].includes(action))
        throw new AppError('Choose a decision.', 400);
      if (
        (action === 'absent' && amount !== 0) ||
        (action === 'half_day' && (amount < p.half || amount >= p.full)) ||
        (['approve', 'on_duty'].includes(action) && amount < p.full)
      )
        throw new AppError('Approved minutes must match the selected day threshold.', 400);
      if (!a.check_out && a.field_started && body.confirmClose !== true)
        throw new AppError('Confirm closing the open shift.', 400);
      await lockSessions(c, emp.id, a.work_date);
      const summary =
        a.field_summary ||
        (a.check_in
          ? await summarize(c, a)
          : { flags: a.field_flags, creditMinutes: 0, intervals: [], wageDeductionApplied: false });
      const status = statusFor(amount, p);
      await closeSessions(c, emp.id, a.work_date);
      ({
        rows: [after],
      } = await c.query(
        `UPDATE attendance SET status=$2,field_state=$3,field_ended=COALESCE(field_ended,now()),
        work_hours=$4,overtime_hours=$5,field_summary=$6,field_version=field_version+1,is_manual_correction=true,
        remarks=$7,is_reviewed=true,updated_by=$8,updated_at=now() WHERE id=$1 RETURNING *`,
        [
          id,
          status,
          action === 'approve' ? 'approved' : action,
          (amount / 60).toFixed(2),
          (Math.max(0, amount - p.overtime) / 60).toFixed(2),
          summary,
          reason,
          user.id,
        ],
      ));
    }
    await audit(c, emp.company_id, id, user, action, reason, snapshot(a), snapshot(after));
    return snapshot(after);
  });
}

// The existing monitor calls this every minute. Claim each alert once even across multiple workers.
async function monitor(notify) {
  await ensure();
  const { rows } = await db.query(`WITH open_shifts AS (
      SELECT a.id,a.field_policy p,a.field_started,a.field_state,a.field_notice,a.field_escalated,
        greatest(a.field_started,s.last_ping_at,b.ended_at) ref,b.started_at break_start,b.ended_at break_end,
        s.id session_id,s.last_lat,s.last_lng,s.last_address
      FROM attendance a
      LEFT JOIN LATERAL (SELECT * FROM work_area_tracking_sessions WHERE employee_id=a.employee_id
        AND tracking_date=a.date ORDER BY started_at DESC LIMIT 1) s ON true
      LEFT JOIN LATERAL (SELECT started_at,ended_at FROM employee_breaks WHERE employee_id=a.employee_id
        AND started_at>=a.field_started ORDER BY started_at DESC LIMIT 1) b ON true
      WHERE a.field_started IS NOT NULL AND a.field_ended IS NULL AND a.field_state<>'incomplete' AND a.deleted_at IS NULL
    ), elapsed AS (
      SELECT *,extract(epoch FROM(now()-ref))/60 mins,
        now()>=field_started+make_interval(hours=>(p->>'maxShift')::int) expired
      FROM open_shifts
    ), alerts AS (
      SELECT *,CASE WHEN expired THEN 'incomplete'
        WHEN break_start IS NOT NULL AND break_end IS NULL AND now()<break_start+make_interval(mins=>(p->>'breakLimit')::int) THEN NULL
        WHEN mins>=(p->>'review')::int AND field_state IN ('active','tracking_pending') THEN 'review'
        WHEN mins>=(p->>'escalate')::int AND (field_escalated IS NULL OR field_escalated<ref) THEN 'escalation'
        WHEN mins>=(p->>'warn')::int AND (field_notice IS NULL OR field_notice<ref) THEN 'offline' END kind
      FROM elapsed
    )
    UPDATE attendance a SET field_notice=now(),field_escalated=CASE WHEN x.kind IN ('review','escalation') THEN now() ELSE a.field_escalated END,
      field_state=CASE WHEN x.expired THEN 'incomplete' WHEN x.kind='review' THEN 'pending_review' ELSE a.field_state END,
      field_flags=CASE WHEN x.expired THEN array_append(a.field_flags,'Missing punch-out')
        WHEN x.kind='review' THEN array_append(a.field_flags,'Extended offline period') ELSE a.field_flags END,
      field_version=field_version+1 FROM alerts x,employees e
      WHERE a.id=x.id AND x.kind IS NOT NULL AND e.id=a.employee_id AND a.field_ended IS NULL
        AND a.field_state=x.field_state AND a.field_notice IS NOT DISTINCT FROM x.field_notice
      RETURNING e.id,e.company_id,e.branch_id,e.created_by,e.employee_code,concat_ws(' ',e.first_name,e.last_name) full_name,
        x.kind,x.ref,x.session_id,x.last_lat,x.last_lng,x.last_address,floor(x.mins)::int mins,a.id attendance_id,a.date::text work_date`);
  for (const r of rows) {
    if (r.kind === 'incomplete') {
      await transaction(async (client) => {
        await lockSessions(client, r.id, r.work_date);
        await closeSessions(client, r.id, r.work_date);
      });
    }
    await notify(r);
  }
}

// Field employees use the same approved-device and location checks even when signed in via the main portal.
const regularPunchOnly = require('../../utils/catchAsync')(async (req, res, next) => {
  const emp = req.user.employee_id;
  if (
    req.user.is_field_tracker ||
    (emp &&
      (
        await db.query(
          'SELECT 1 FROM employee_tracker_credentials WHERE employee_id=$1 AND is_active LIMIT 1',
          [emp],
        )
      ).rowCount)
  )
    throw new AppError('Use Field Tracker for attendance on your approved phone.', 403);
  next();
});

module.exports = {
  regularPunchOnly,
  ensure,
  transaction,
  policy,
  activePolicy,
  fields,
  validate,
  cache,
  admin,
  scope,
  assertTeam,
  audit,
  snapshot,
  summarize,
  review,
  flag,
  tracking,
  checkout,
  monitor,
  finalStates,
  closeSessions,
};
