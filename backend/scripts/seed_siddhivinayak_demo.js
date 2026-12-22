const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const bcrypt = require('bcrypt');
const db = require('../src/config/database');
const moment = require('moment-timezone');

const TZ = 'Asia/Kolkata';
const today = moment().tz(TZ).format('YYYY-MM-DD');
const tomorrow = moment().tz(TZ).add(1, 'day').format('YYYY-MM-DD');
const yesterday = moment().tz(TZ).subtract(1, 'day').format('YYYY-MM-DD');

async function seed() {
  console.log('Seeding Siddhivinayak Group Field Operations demo data...');
  const pwdHash = await bcrypt.hash('Demo@1234', 10);
  const trackerPwdHash = await bcrypt.hash('Tracker@2026', 10);

  // 1. Company & Branch
  let comp = (await db.query(`SELECT id FROM companies WHERE name ILIKE '%Siddhivinayak%' LIMIT 1`)).rows[0];
  if (!comp) {
    const legacy = (await db.query(`SELECT id FROM companies WHERE deleted_at IS NULL ORDER BY created_at ASC LIMIT 1`)).rows[0];
    if (legacy) {
      await db.query(`UPDATE companies SET name = 'Siddhivinayak Group' WHERE id = $1`, [legacy.id]);
      comp = legacy;
    } else {
      comp = (await db.query(`INSERT INTO companies (name) VALUES ('Siddhivinayak Group') RETURNING id`)).rows[0];
    }
  }
  const companyId = comp.id;

  let branch = (await db.query(`SELECT id FROM branches WHERE company_id = $1 AND deleted_at IS NULL LIMIT 1`, [companyId])).rows[0];
  if (!branch) {
    branch = (await db.query(`INSERT INTO branches (company_id, branch_name) VALUES ($1, 'Pune Municipal Operations') RETURNING id`, [companyId])).rows[0];
  }
  const branchId = branch.id;

  // Department & Designation
  let dept = (await db.query(`SELECT id FROM departments WHERE deleted_at IS NULL LIMIT 1`)).rows[0];
  if (!dept) {
    dept = (await db.query(`INSERT INTO departments (company_id, branch_id, name, department_code) VALUES ($1, $2, 'Street Cleaning Operations', 'SCO') RETURNING id`, [companyId, branchId])).rows[0];
  }
  let desig = (await db.query(`SELECT id FROM designations WHERE deleted_at IS NULL LIMIT 1`)).rows[0];
  if (!desig) {
    desig = (await db.query(`INSERT INTO designations (company_id, department_id, title, designation_code) VALUES ($1, $2, 'Sanitation Worker', 'SW-01') RETURNING id`, [companyId, dept.id])).rows[0];
  }

  // Ensure roles exist
  const roleMap = {};
  const roleRows = (await db.query(`SELECT id, name FROM roles`)).rows;
  for (const r of roleRows) roleMap[r.name.toUpperCase().replace(/\s+/g, '_')] = r.id;

  async function ensureUser(email, first, last, roleKey, hash = pwdHash) {
    const existing = (await db.query(`SELECT id FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1`, [email])).rows[0];
    if (existing) {
      await db.query(`UPDATE users SET company_id = $2, branch_id = $3, is_active = true WHERE id = $1`, [existing.id, companyId, branchId]);
      return existing.id;
    }
    const r = await db.query(
      `INSERT INTO users (role_id, email, password_hash, first_name, last_name, company_id, branch_id, is_active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,true) RETURNING id`,
      [roleMap[roleKey] || roleMap['EMPLOYEE'], email, hash, first, last, companyId, branchId]
    );
    return r.rows[0].id;
  }

  // Ensure key accounts exist
  const trackerAdminId = await ensureUser('tracker@technobuzz.com', 'Tracker', 'Admin', 'TRACKER_ADMIN', trackerPwdHash);
  const supervisorId = await ensureUser('supervisor@siddhivinayak.com', 'Rajesh', 'Kulkarni', 'SUPERVISOR');
  const reviewerId = await ensureUser('reviewer@siddhivinayak.com', 'Meera', 'Deshmukh', 'INDEPENDENT_REVIEWER');
  const inspectorId = await ensureUser('inspector@siddhivinayak.com', 'Vikram', 'Joshi', 'INSPECTOR');
  await ensureUser('hr@siddhivinayak.com', 'Sneha', 'Patil', 'HR');

  // 2. Zones & Wards
  async function ensureZone(name, code, desc) {
    const ex = (await db.query(`SELECT id FROM street_zones WHERE company_id = $1 AND code = $2 LIMIT 1`, [companyId, code])).rows[0];
    if (ex) return ex.id;
    return (await db.query(`INSERT INTO street_zones (company_id, name, code, description, created_by) VALUES ($1,$2,$3,$4,$5) RETURNING id`, [companyId, name, code, desc, trackerAdminId])).rows[0].id;
  }
  const zoneA = await ensureZone('Zone A — Shivajinagar', 'ZN-A', 'Central Pune commercial corridors');
  const zoneB = await ensureZone('Zone B — Kothrud', 'ZN-B', 'West Pune residential and arterial roads');

  async function ensureWard(zoneId, name, code) {
    const ex = (await db.query(`SELECT id FROM street_wards WHERE company_id = $1 AND code = $2 LIMIT 1`, [companyId, code])).rows[0];
    if (ex) return ex.id;
    return (await db.query(`INSERT INTO street_wards (company_id, zone_id, name, code, created_by) VALUES ($1,$2,$3,$4,$5) RETURNING id`, [companyId, zoneId, name, code, trackerAdminId])).rows[0].id;
  }
  const ward1 = await ensureWard(zoneA, 'Ward 12 — JM Road', 'WD-12');
  const ward2 = await ensureWard(zoneA, 'Ward 14 — FC Road', 'WD-14');
  const ward3 = await ensureWard(zoneB, 'Ward 21 — Paud Road', 'WD-21');

  // 3. Employees (6 workers covering EVERY workflow state!)
  const workers = [
    { code: 'SG001', email: 'worker1@siddhivinayak.com', first: 'Amit', last: 'Shinde', phone: '9822000001', street: 'JM Road Segment 1 (Street A)', seg: 'SEG-JM1', zone: zoneA, ward: ward1, lat: 18.5204, lng: 73.8567, state: 'inside', dev: 'approved', face: 'approved' },
    { code: 'SG002', email: 'worker2@siddhivinayak.com', first: 'Suresh', last: 'Pawar', phone: '9822000002', street: 'FC Road Segment 2 (Street B)', seg: 'SEG-FC2', zone: zoneA, ward: ward2, lat: 18.5284, lng: 73.8414, state: 'outside', dev: 'approved', face: 'approved' },
    { code: 'SG003', email: 'worker3@siddhivinayak.com', first: 'Priya', last: 'More', phone: '9822000003', street: 'JM Road Segment 3 (Street C)', seg: 'SEG-JM3', zone: zoneA, ward: ward1, lat: 18.5240, lng: 73.8490, state: 'checking_location', dev: 'approved', face: 'approved' },
    { code: 'SG004', email: 'worker4@siddhivinayak.com', first: 'Ganesh', last: 'Jadhav', phone: '9822000004', street: 'Paud Road Segment 1 (Street D)', seg: 'SEG-PR1', zone: zoneB, ward: ward3, lat: 18.5074, lng: 73.8077, state: 'authorized_break', dev: 'approved', face: 'approved' },
    { code: 'SG005', email: 'worker5@siddhivinayak.com', first: 'Sunita', last: 'Gaikwad', phone: '9822000005', street: 'Paud Road Segment 2 (Street E)', seg: 'SEG-PR2', zone: zoneB, ward: ward3, lat: 18.5095, lng: 73.8120, state: 'tracking_pending', dev: 'pending', face: 'pending' },
    { code: 'SG006', email: 'worker6@siddhivinayak.com', first: 'Ramesh', last: 'Chavan', phone: '9822000006', street: 'FC Road Segment 1 (Street F)', seg: 'SEG-FC1', zone: zoneA, ward: ward2, lat: 18.5255, lng: 73.8430, state: 'missing_start', dev: 'revoked', face: 'resubmission_requested' },
  ];

  const empIds = {};
  const areaIds = {};

  for (const w of workers) {
    const uid = await ensureUser(w.email, w.first, w.last, 'EMPLOYEE');
    let emp = (await db.query(`SELECT id FROM employees WHERE employee_code = $1 LIMIT 1`, [w.code])).rows[0];
    if (!emp) {
      emp = (await db.query(
        `INSERT INTO employees (user_id, employee_code, department_id, designation_id, first_name, last_name, contact_number, hire_date, status, company_id, branch_id, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'active',$9,$10,$11) RETURNING id`,
        [uid, w.code, dept.id, desig.id, w.first, w.last, w.phone, '2025-01-15', companyId, branchId, supervisorId]
      )).rows[0];
    }
    empIds[w.code] = emp.id;

    // Field login credentials
    await db.query(
      `INSERT INTO employee_tracker_credentials (employee_id, company_id, branch_id, username, password_hash, is_active, created_by)
       VALUES ($1,$2,$3,$4,$5,true,$6)
       ON CONFLICT (employee_id) DO NOTHING`,
      [emp.id, companyId, branchId, w.code.toLowerCase(), pwdHash, trackerAdminId]
    );

    // Work Area / Street Segment
    let wa = (await db.query(`SELECT id FROM employee_work_areas WHERE employee_id = $1 AND segment_code = $2 LIMIT 1`, [emp.id, w.seg])).rows[0];
    if (!wa) {
      wa = (await db.query(
        `INSERT INTO employee_work_areas (employee_id, company_id, branch_id, route_name, description, latitude, longitude, radius_m, zone_id, ward_id, segment_code, shift_name, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,250,$8,$9,$10,'Morning',$11) RETURNING id`,
        [emp.id, companyId, branchId, w.street, `Assigned cleaning segment ${w.seg}`, w.lat, w.lng, w.zone, w.ward, w.seg, trackerAdminId]
      )).rows[0];
    }
    areaIds[w.code] = wa.id;

    // Daily Roster
    const hasRoster = (await db.query(`SELECT id FROM street_rosters WHERE employee_id = $1 AND start_date <= $2::date LIMIT 1`, [emp.id, today])).rows[0];
    if (!hasRoster) {
      await db.query(
        `INSERT INTO street_rosters (company_id, employee_id, supervisor_id, work_area_id, zone_id, ward_id, roster_type, start_date, shift_name, shift_start, shift_end, is_published, published_at, published_by, status, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,'recurring',$7,'Morning','08:00','16:30',true,NOW(),$8,'published',$8)`,
        [companyId, emp.id, supervisorId, wa.id, w.zone, w.ward, yesterday, trackerAdminId]
      );
    }

    // Device Approval Status
    await db.query(
      `INSERT INTO employee_registered_devices (employee_id, device_id, device_name, device_platform, approval_status, device_role, approved_by, approved_at, revocation_reason)
       VALUES ($1,$2,$3,'Android',$4::varchar,'employee',$5,CASE WHEN $4::text='approved' THEN NOW() ELSE NULL END,$6)
       ON CONFLICT (employee_id) DO NOTHING`,
      [emp.id, `DEV-${w.code}-001`, `${w.first}'s Android Phone`, w.dev, w.dev === 'approved' ? trackerAdminId : null, w.dev === 'revoked' ? 'Phone reported lost' : null]
    );
    const hasDevEv = (await db.query(`SELECT id FROM device_approval_events WHERE employee_id = $1 LIMIT 1`, [emp.id])).rows[0];
    if (!hasDevEv) {
      await db.query(
        `INSERT INTO device_approval_events (company_id, employee_id, device_id, device_name, device_role, event_type, reason, acted_by)
         VALUES ($1,$2,$3,$4,'employee',$5,$6,$7)`,
        [companyId, emp.id, `DEV-${w.code}-001`, `${w.first}'s Android Phone`, w.dev, w.dev === 'revoked' ? 'Reported lost and revoked' : `Device ${w.dev}`, trackerAdminId]
      );
    }

    // 5-Capture Face Enrollment
    const hasFace = (await db.query(`SELECT id FROM face_enrollment_requests WHERE employee_id = $1 LIMIT 1`, [emp.id])).rows[0];
    if (!hasFace) {
      const captures = ['straight', 'left', 'right', 'up', 'front'].map((angle) => ({ angle, quality: 'good', capturedAt: new Date().toISOString() }));
      await db.query(
        `INSERT INTO face_enrollment_requests (company_id, employee_id, consent_accepted, consent_at, captures, quality_summary, status, reviewed_by, reviewed_at, review_reason)
         VALUES ($1,$2,true,NOW(),$3::jsonb,'{"avgLighting":"good","blurCount":0,"posesCompleted":5}'::jsonb,$4::varchar,$5,CASE WHEN $4::text!='pending' THEN NOW() ELSE NULL END,$6)`,
        [companyId, emp.id, JSON.stringify(captures), w.face, w.face !== 'pending' ? reviewerId : null, w.face === 'resubmission_requested' ? 'Image #2 was too dark — please retake in daylight' : (w.face === 'approved' ? 'Verified against employee ID card' : null)]
      );
    }
  }

  // Example temporary 2-day reassignment (SG001 normally Street A, moved temporarily today-tomorrow to Street B)
  const hasTemp = (await db.query(`SELECT id FROM street_rosters WHERE employee_id = $1 AND roster_type = 'temporary' LIMIT 1`, [empIds['SG001']])).rows[0];
  if (!hasTemp) {
    await db.query(
      `INSERT INTO street_rosters (company_id, employee_id, supervisor_id, work_area_id, zone_id, ward_id, roster_type, start_date, end_date, shift_name, shift_start, shift_end, is_published, published_at, published_by, status, notes, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,'temporary',$7,$8,'Morning','08:00','16:30',true,NOW(),$9,'published','Two-day reassignment: expires back to Street A',$9)`,
      [companyId, empIds['SG001'], supervisorId, areaIds['SG002'], zoneA, ward2, today, tomorrow, trackerAdminId]
    );
  }

  // 4. Worked Example Shift Summary (SG001: 08:00 to 16:30 = 510 min -> 452 inside, 10 outside, 30 break, 18 unknown -> 28 min short!)
  await db.query(
    `INSERT INTO attendance (employee_id, branch_id, date, status, check_in, check_out, work_hours, punch_method, verification_source, created_by)
     VALUES ($1,$2,$3::date,'present','08:00:00','16:30:00',8.5,'face_self','face_self',$4)
     ON CONFLICT (employee_id, date) DO NOTHING`,
    [empIds['SG001'], branchId, today, supervisorId]
  );
  const sess1 = (await db.query(`SELECT id FROM work_area_tracking_sessions WHERE employee_id = $1 AND tracking_date = $2::date LIMIT 1`, [empIds['SG001'], today])).rows[0];
  if (!sess1) {
    await db.query(
      `INSERT INTO work_area_tracking_sessions
        (employee_id, company_id, branch_id, work_area_id, tracking_date, started_at, status, current_zone_status, gps_state,
         last_lat, last_lng, last_address, last_distance_m, last_ping_at, last_reliable_gps_at, last_accuracy_m,
         checkin_method, inside_minutes, outside_minutes, break_minutes, transfer_minutes, unknown_minutes, target_minutes, device_id, device_name)
       VALUES ($1,$2,$3,$4,$5::date,NOW() - interval '3 hours','active','inside','inside',
               18.5204,73.8567,'JM Road Segment 1, Pune',22,NOW(),NOW(),12,
               'self_face',452,10,30,0,18,480,'DEV-SG001-001','Amit''s Android Phone')`,
      [empIds['SG001'], companyId, branchId, areaIds['SG001'], today]
    );
  }

  // SG002 — Confirmed Exit (Outside street, 3 readings over 120s)
  await db.query(
    `INSERT INTO attendance (employee_id, branch_id, date, status, check_in, punch_method, verification_source, created_by)
     VALUES ($1,$2,$3::date,'present','08:12:00','face_self','face_self',$4)
     ON CONFLICT (employee_id, date) DO NOTHING`,
    [empIds['SG002'], branchId, today, supervisorId]
  );
  let sess2 = (await db.query(`SELECT id FROM work_area_tracking_sessions WHERE employee_id = $1 AND tracking_date = $2::date LIMIT 1`, [empIds['SG002'], today])).rows[0];
  if (!sess2) {
    sess2 = (await db.query(
      `INSERT INTO work_area_tracking_sessions
        (employee_id, company_id, branch_id, work_area_id, tracking_date, started_at, status, current_zone_status, gps_state,
         consecutive_outside_count, last_lat, last_lng, last_address, last_distance_m, last_ping_at, last_reliable_gps_at, last_accuracy_m,
         checkin_method, device_id, device_name)
       VALUES ($1,$2,$3,$4,$5::date,NOW() - interval '2 hours','active','outside','outside',
               4,18.5325,73.8470,'Near Shivajinagar Bus Stand, Pune',480,NOW(),NOW(),15,
               'self_face','DEV-SG002-001','Suresh''s Android Phone') RETURNING id`,
      [empIds['SG002'], companyId, branchId, areaIds['SG002'], today]
    )).rows[0];
    await db.query(
      `INSERT INTO work_area_exits (session_id, employee_id, company_id, branch_id, work_area_id, route_name, exit_date, exit_time, duration_minutes, exit_lat, exit_lng, exit_address, max_distance_m, is_confirmed, readings_count, span_seconds, incident_status)
       VALUES ($1,$2,$3,$4,$5,'FC Road Segment 2 (Street B)',$6::date,NOW() - interval '5 minutes',5,18.5325,73.8470,'Near Shivajinagar Bus Stand, Pune',480,true,4,180,'open')`,
      [sess2.id, empIds['SG002'], companyId, branchId, areaIds['SG002'], today]
    );
  }

  // SG003 — Checking location (possible exit, 2 readings so far)
  await db.query(
    `INSERT INTO attendance (employee_id, branch_id, date, status, check_in, punch_method, verification_source, created_by)
     VALUES ($1,$2,$3::date,'present','08:04:00','face_self','face_self',$4)
     ON CONFLICT (employee_id, date) DO NOTHING`,
    [empIds['SG003'], branchId, today, supervisorId]
  );
  const sess3 = (await db.query(`SELECT id FROM work_area_tracking_sessions WHERE employee_id = $1 AND tracking_date = $2::date LIMIT 1`, [empIds['SG003'], today])).rows[0];
  if (!sess3) {
    await db.query(
      `INSERT INTO work_area_tracking_sessions
        (employee_id, company_id, branch_id, work_area_id, tracking_date, started_at, status, current_zone_status, gps_state,
         consecutive_outside_count, last_lat, last_lng, last_address, last_distance_m, last_ping_at, last_reliable_gps_at, last_accuracy_m,
         checkin_method, device_id, device_name)
       VALUES ($1,$2,$3,$4,$5::date,NOW() - interval '2 hours','active','checking','checking_location',
               2,18.5262,73.8510,'Edge of JM Road Segment 3',275,NOW(),NOW(),85,
               'self_face','DEV-SG003-001','Priya''s Android Phone')`,
      [empIds['SG003'], companyId, branchId, areaIds['SG003'], today]
    );
  }

  // SG004 — Authorized Break
  await db.query(
    `INSERT INTO attendance (employee_id, branch_id, date, status, check_in, punch_method, verification_source, created_by)
     VALUES ($1,$2,$3::date,'present','08:00:00','face_self','face_self',$4)
     ON CONFLICT (employee_id, date) DO NOTHING`,
    [empIds['SG004'], branchId, today, supervisorId]
  );
  let sess4 = (await db.query(`SELECT id FROM work_area_tracking_sessions WHERE employee_id = $1 AND tracking_date = $2::date LIMIT 1`, [empIds['SG004'], today])).rows[0];
  if (!sess4) {
    sess4 = (await db.query(
      `INSERT INTO work_area_tracking_sessions
        (employee_id, company_id, branch_id, work_area_id, tracking_date, started_at, status, current_zone_status, gps_state,
         last_lat, last_lng, last_address, last_distance_m, last_ping_at, last_reliable_gps_at, last_accuracy_m,
         checkin_method, device_id, device_name)
       VALUES ($1,$2,$3,$4,$5::date,NOW() - interval '3 hours','active','inside','authorized_break',
               18.5074,73.8077,'Paud Road Rest Point',15,NOW(),NOW(),10,
               'self_face','DEV-SG004-001','Ganesh''s Android Phone') RETURNING id`,
      [empIds['SG004'], companyId, branchId, areaIds['SG004'], today]
    )).rows[0];
    await db.query(
      `INSERT INTO employee_breaks (employee_id, session_id, break_type, started_at, notes)
       VALUES ($1,$2,'authorized',NOW() - interval '12 minutes','Scheduled tea break')`,
      [empIds['SG004'], sess4.id]
    );
  }

  // SG005 — Supervisor Scan 1:Many -> Present / Tracking Pending (08:00 confirmed, awaiting GPS!)
  await db.query(
    `INSERT INTO attendance (employee_id, branch_id, date, status, check_in, punch_method, verification_source, marked_by, created_by)
     VALUES ($1,$2,$3::date,'present','08:00:00','supervisor_scan','supervisor_scan',$4,$4)
     ON CONFLICT (employee_id, date) DO NOTHING`,
    [empIds['SG005'], branchId, today, supervisorId]
  );
  const hasHandoff = (await db.query(`SELECT id FROM attendance_handoffs WHERE employee_id = $1 AND work_date = $2::date LIMIT 1`, [empIds['SG005'], today])).rows[0];
  if (!hasHandoff) {
    await db.query(
      `INSERT INTO attendance_handoffs (company_id, employee_id, supervisor_user_id, work_date, work_area_id, match_confidence, liveness_verified, confirmed_at, unverified_minutes, status)
       VALUES ($1,$2,$3,$4::date,$5,97.4,true,NOW() - interval '6 minutes',6,'tracking_pending')`,
      [companyId, empIds['SG005'], supervisorId, today, areaIds['SG005']]
    );
  }

  // 5. Temporary Street Transfer
  const hasTr = (await db.query(`SELECT id FROM street_transfers WHERE company_id = $1 LIMIT 1`, [companyId])).rows[0];
  if (!hasTr) {
    await db.query(
      `INSERT INTO street_transfers (company_id, employee_id, from_work_area_id, to_work_area_id, authorized_by, effective_at, ended_at, transfer_minutes, reason, status)
       VALUES ($1,$2,$3,$4,$5,NOW() - interval '90 minutes',NOW() - interval '75 minutes',15,'Drainage clearing support on FC Road','completed')`,
      [companyId, empIds['SG001'], areaIds['SG001'], areaIds['SG002'], supervisorId]
    );
  }

  // 6. Cleaning Inspections (Pass & Rework; remaining streets naturally show Uninspected!)
  const hasIns = (await db.query(`SELECT id FROM cleaning_inspections WHERE company_id = $1 LIMIT 1`, [companyId])).rows[0];
  if (!hasIns) {
    await db.query(
      `INSERT INTO cleaning_inspections (company_id, work_area_id, zone_id, ward_id, segment_code, employee_id, inspector_id, inspection_date, outcome, notes, rework_required, status, closed_at)
       VALUES ($1,$2,$3,$4,'SEG-JM1',$5,$6,$7::date,'pass','Sweeping and waste collection complete. Zero debris.',false,'closed',NOW())`,
      [companyId, areaIds['SG001'], zoneA, ward1, empIds['SG001'], inspectorId, today]
    );
    await db.query(
      `INSERT INTO cleaning_inspections (company_id, work_area_id, zone_id, ward_id, segment_code, employee_id, inspector_id, inspection_date, outcome, notes, rework_required, rework_notes, status)
       VALUES ($1,$2,$3,$4,'SEG-FC2',$5,$6,$7::date,'rework','Leaves and litter near bus shelter require clearing.',true,'Re-inspect after 14:00 IST cleanup','rework_open')`,
      [companyId, areaIds['SG002'], zoneA, ward2, empIds['SG002'], inspectorId, today]
    );
  }

  // 7. Disputes (1 pending with supervisor context note, 1 approved manual correction)
  const hasDisp = (await db.query(`SELECT id FROM attendance_disputes WHERE company_id = $1 LIMIT 1`, [companyId])).rows[0];
  if (!hasDisp) {
    await db.query(
      `INSERT INTO attendance_disputes (company_id, employee_id, attendance_date, event_type, reason, supervisor_note, supervisor_user_id, supervisor_noted_at, reviewer_decision)
       VALUES ($1,$2,$3::date,'signal_loss','Mobile network dropped near underpass for 18 minutes during active sweeping.','Verified crew was on JM Road at 10:15 IST during routine round.',$4,NOW(),'pending')`,
      [companyId, empIds['SG001'], today, supervisorId]
    );
    await db.query(
      `INSERT INTO attendance_disputes (company_id, employee_id, attendance_date, event_type, reason, supervisor_note, supervisor_user_id, reviewer_id, reviewer_decision, reviewer_reason, reviewer_decided_at, manual_correction_type)
       VALUES ($1,$2,$3::date,'supervisor_receipt','Old phone battery died before tapping Start Tracking.','Confirmed worker reported on time at 08:00.',$4,$5,'approved','Approved manual correction — remains flagged separately from face check-in.',NOW(),'manual_correction')`,
      [companyId, empIds['SG003'], yesterday, supervisorId, reviewerId]
    );
  }

  // 8. Report Revision & Schedule Run
  const hasRev = (await db.query(`SELECT id FROM report_revisions WHERE company_id = $1 LIMIT 1`, [companyId])).rows[0];
  if (!hasRev) {
    await db.query(
      `INSERT INTO report_revisions (company_id, report_code, work_date, revision_number, previous_summary, new_summary, reason, changed_by)
       VALUES ($1,'R05',$2::date,1,'{"insideMinutes":452,"unknownMinutes":18,"shortMinutes":28}'::jsonb,'{"insideMinutes":470,"unknownMinutes":0,"shortMinutes":10}'::jsonb,'Illustrative example: delayed GPS samples verified 18 unknown minutes as inside.',$3)`,
      [companyId, yesterday, reviewerId]
    );
  }
  const hasRun = (await db.query(`SELECT id FROM report_schedule_runs WHERE company_id = $1 LIMIT 1`, [companyId])).rows[0];
  if (!hasRun) {
    await db.query(
      `INSERT INTO report_schedule_runs (company_id, schedule_slot, work_date, status, triggered_by, summary)
       VALUES ($1,'start_plus_15',$2::date,'completed',$3,'{"totalAssigned":6,"checkedIn":5,"trackingPending":1,"onLeave":0,"missingStarts":1}'::jsonb)`,
      [companyId, today, trackerAdminId]
    );
  }

  console.log('\nSeed complete! Demo login credentials:');
  console.log('  Admin / Tracker Portal : tracker@technobuzz.com / Tracker@2026');
  console.log('  Supervisor             : supervisor@siddhivinayak.com / Demo@1234');
  console.log('  Independent Reviewer   : reviewer@siddhivinayak.com / Demo@1234');
  console.log('  Inspector              : inspector@siddhivinayak.com / Demo@1234');
  console.log('  HR                     : hr@siddhivinayak.com / Demo@1234');
  console.log('  Field Worker (SG001)   : sg001 / Demo@1234 (or worker1@siddhivinayak.com)');
  console.log('  Field Worker (SG005)   : sg005 / Demo@1234 (has Present / Tracking pending receipt!)');
  await db.pool.end();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
