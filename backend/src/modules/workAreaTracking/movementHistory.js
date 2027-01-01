const db = require('../../config/database');

// This projection never updates an attendance decision, incident or raw fix.
const MAX_ERROR_M = 30;
const MAX_WALK_MPS = 3.5;
const STOP_SECONDS = 120;

async function movementHistory(employeeId, date, distanceMeters, sessionId = null) {
  const { rows } = await db.query(
    `WITH shifts AS (
       SELECT s.id, a.field_policy
       FROM work_area_tracking_sessions s
       LEFT JOIN attendance a ON a.employee_id=s.employee_id AND a.date=s.tracking_date AND a.deleted_at IS NULL
       WHERE s.employee_id=$1 AND s.tracking_date=$2::date AND ($3::uuid IS NULL OR s.id=$3)
     )
     SELECT l.session_id,l.latitude,l.longitude,l.accuracy,l.recorded_at,l.address,
            l.is_reliable,l.is_delayed_sync,l.is_outside,l.distance_from_area_m,
            coalesce((s.field_policy->>'gapSeconds')::int,75) AS gap_seconds,
            coalesce((s.field_policy->>'accuracy')::int,100) AS max_error,
            (SELECT x.id FROM work_area_exits x WHERE x.session_id=s.id AND x.is_confirmed
              AND NOT x.is_pre_declared AND l.recorded_at>=x.exit_time
              AND (x.return_time IS NULL OR l.recorded_at<x.return_time)
              ORDER BY x.exit_time DESC LIMIT 1) AS incident,
            EXISTS(SELECT 1 FROM employee_breaks b WHERE b.employee_id=$1 AND b.session_id=s.id AND b.started_at<=l.recorded_at
              AND (b.ended_at IS NULL OR b.ended_at>l.recorded_at)) AS on_break,
            (SELECT max(b.ended_at) FROM employee_breaks b WHERE b.employee_id=$1 AND b.session_id=s.id AND b.ended_at<=l.recorded_at) AS after_break
     FROM shifts s JOIN employee_location_logs l ON l.session_id=s.id
     WHERE l.employee_id=$1 ORDER BY l.recorded_at, l.accuracy ASC NULLS LAST, l.id`,
    [employeeId, date, sessionId]
  );
  const raw = rows.map(r => ({
    ...r,
    latitude: r.latitude == null ? null : Number(r.latitude),
    longitude: r.longitude == null ? null : Number(r.longitude),
    accuracy: r.accuracy == null ? null : Number(r.accuracy),
    distance_from_area_m: r.distance_from_area_m == null ? null : Number(r.distance_from_area_m),
    time: +new Date(r.recorded_at)
  }));
  const distance = (a, b) => distanceMeters(a.latitude, a.longitude, b.latitude, b.longitude);
  const elapsed = (a, b) => (b.time - a.time) / 1000;
  const boundary = (a, b) => a.session_id !== b.session_id || +new Date(a.after_break) !== +new Date(b.after_break);
  const jitter = (a, b) => Math.max(6, Math.hypot(a.accuracy, b.accuracy));
  const candidates = [];
  let lastRejectedAt = -Infinity;
  let weakFixes = 0;
  for (const p of raw) {
    const previous = candidates[candidates.length - 1];
    if (!Number.isFinite(p.latitude) || !Number.isFinite(p.longitude) || !Number.isFinite(p.time) ||
        Math.abs(p.latitude) > 90 || Math.abs(p.longitude) > 180 || (!p.latitude && !p.longitude)) {
      p.reason = 'Invalid fix';
    } else if (p.on_break) p.reason = 'Break';
    else if (!Number.isFinite(p.accuracy) || p.accuracy <= 0 ||
             p.accuracy > Math.min(p.max_error, MAX_ERROR_M)) p.reason = 'Low GPS accuracy';
    else if (!p.is_reliable) p.reason = 'Unverified fix';
    else if (previous?.time === p.time && previous.session_id === p.session_id) p.reason = 'Duplicate';
    else {
      p.state = p.is_outside ? (p.incident ? 'outside' : 'uncertain') : 'inside';
      // Allow one noisy reading between reliable positions. The time, speed,
      // break and session checks below still apply. Never credit that interval as outside.
      p.interrupted = weakFixes > 1 || (previous && previous.time < lastRejectedAt && lastRejectedAt < p.time);
      p.weakBetween = weakFixes > 0;
      weakFixes = 0;
      candidates.push(p);
    }
    if (p.reason === 'Low GPS accuracy' && p.is_reliable && p.accuracy > MAX_ERROR_M) weakFixes++;
    else if (p.reason && p.reason !== 'Duplicate') lastRejectedAt = p.time;
  }

  const trail = [];
  let previous, anchor, stillSince, walked = 0, outside = 0, gaps = 0, outsidePoints = 0;
  let tracked = 0;
  for (let i = 0; i < candidates.length; i++) {
    const p = candidates[i], next = candidates[i + 1];
    const dt = previous && elapsed(previous, p);
    const continuous = previous && !p.interrupted && !boundary(previous, p) && dt > 0 && dt <= p.gap_seconds &&
      (!p.weakBetween || distance(previous,p) <= 60);
    // A lone excursion followed by a return to the same accuracy circle is not evidence of walking.
    if (continuous && !p.weakBetween && next && !next.weakBetween && !next.interrupted &&
        !boundary(p, next) && elapsed(p, next) <= p.gap_seconds &&
        distance(previous, next) <= jitter(previous, next) &&
        distance(previous, p) > Math.max(18, jitter(previous, p) * 1.5) &&
        distance(p, next) > Math.max(18, jitter(p, next) * 1.5)) {
      p.reason = 'Isolated GPS spike';
      delete p.state;
      continue;
    }
    if (p.state === 'outside') outsidePoints++;
    const jump = continuous && distance(previous, p) > MAX_WALK_MPS * dt + Math.min(12, jitter(previous, p));
    let gap = '';
    if (previous) {
      if (boundary(previous, p)) gap = previous.session_id !== p.session_id ? 'New session' : 'Break';
      else if (!continuous) gap = 'GPS gap';
      else if (jump) gap = 'Too fast for walking';
    }
    if (gap) gaps++;
    if (continuous && !gap && !p.weakBetween) tracked += dt;
    if (continuous && !gap && !p.weakBetween && p.state === 'outside' && previous.state === 'outside' &&
        p.incident === previous.incident) outside += dt;

    // Anchor to an actual reading. Small steps accumulate until displacement exceeds GPS noise.
    const last = trail[trail.length - 1];
    const moved = anchor && distance(anchor, p) > jitter(anchor, p);
    const stationary = anchor && !gap && !moved;
    if (stationary) {
      last.until = p.recorded_at;
      const seconds = elapsed(stillSince, p);
      if (seconds >= STOP_SECONDS) anchor.stop_seconds = Math.round(seconds);
    }
    if (!stationary || last.state !== p.state || last.incident !== p.incident) {
      const node = {
        latitude: stationary ? anchor.latitude : p.latitude,
        longitude: stationary ? anchor.longitude : p.longitude,
        accuracy: stationary ? Math.max(anchor.accuracy, p.accuracy) : p.accuracy,
        state: p.state, incident: p.incident, is_outside: p.state === 'outside',
        recorded_at: p.recorded_at, until: p.recorded_at,
        weak_link: !!(p.weakBetween && previous && !gap && !stationary),
        gap, gap_seconds: gap ? Math.round(dt) : 0
      };
      if (!stationary) {
        if (anchor && !gap) walked += distance(anchor, p);
        anchor = node;
        stillSince = p;
      }
      trail.push(node);
    } else p.reason = 'Within GPS noise';
    previous = p;
  }

  // A gap can extend beyond the actual break on either side. Return the
  // recorded times separately so replay can change the icon without adding fixes.
  const breakPeriods = trail.some(p => p.gap === 'Break') ? (await db.query(
    `SELECT b.started_at, COALESCE(b.ended_at, s.stopped_at) AS ended_at
     FROM employee_breaks b
     JOIN work_area_tracking_sessions s ON s.id=b.session_id AND s.employee_id=b.employee_id
     WHERE b.employee_id=$1 AND s.tracking_date=$2::date AND ($3::uuid IS NULL OR s.id=$3)
     ORDER BY b.started_at`,
    [employeeId, date, sessionId]
  )).rows : [];

  // Do not send query-only metadata or duplicate addresses in the map geometry.
  for (const p of raw) {
    delete p.time;
    delete p.interrupted;
    delete p.weakBetween;
    delete p.after_break;
    delete p.max_error;
    delete p.gap_seconds;
    delete p.incident;
  }
  return {
    trail, raw_trail: raw, raw_points_count: raw.length, break_periods: breakPeriods,
    tracked_seconds: Math.round(tracked), total_walked_m: Math.round(walked), confirmed_outside_seconds: Math.round(outside),
    outside_points_count: outsidePoints,
    gap_count: gaps, stop_count: trail.filter(p => p.stop_seconds).length
  };
}

module.exports = movementHistory;
