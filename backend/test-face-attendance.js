// node --test test-face-attendance.js. No camera, network, database, or real employee records.
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const db = { query: async () => ({ rows: [] }) };
const dbPath = require.resolve('./src/config/database');
require.cache[dbPath] = { exports: db, loaded: true, id: dbPath, filename: dbPath };
const live = require('./src/modules/faceAttendance/liveScan');
const client = require('./src/modules/faceAttendance/sface.service');
const tracker = require('./src/modules/workAreaTracking/workAreaTracking.service');
const attendance = require('./src/modules/faceAttendance/faceAttendance.service');
const operations = require('./src/modules/fieldOperations/fieldOperations.service');
const user = { id: 'user', employee_id: 'e', company_id: 'c', role: 'EMPLOYEE' };
const profile = { id: 'e', company_id: 'c', status: 'active', approval_status: 'approved' };
const descriptor = Array(128).fill(0.05);
const reference = 'data:image/jpeg;base64,example';
const success = { live: true, matched: true, score: 0.78 };
let writes, logs, stops, shift, photo, candidates, fences, checks, routes;
function capture(purpose) {
  const { id } = live.issue(purpose);
  const frames = Array.from({ length: 5 }, () => 'data:image/jpeg;base64,' + Buffer.from(randomUUID()).toString('base64'));
  return { deviceId: 'phone', facePhoto: frames[0], photoDataUrl: frames[0], proof: {id, frames},
    latitude: 19, longitude: 73, descriptor };
}

beforeEach(() => {
  Object.assign(process.env, { FACE_SERVICE_URL: 'http://127.0.0.1:8001', FACE_SERVICE_THRESHOLD: '0.363' });
  writes = []; logs = []; stops = 0; checks = 0; shift = []; photo = reference; fences = []; routes = [];
  candidates = [{ ...profile, descriptor, photo_data: reference }];
  tracker.stopTracking = async () => { stops++; return {}; };
  client.checkLive = async () => { checks++; return success; };
  db.query = async (sql, params) => {
    sql = sql.trim();
    if (/^(CREATE|ALTER|INSERT INTO roles|SELECT id FROM roles)/.test(sql)) return {rows: []};
    if (sql.includes('INSERT INTO face_attendance_logs')) { logs.push(params); return {rows: []}; }
    if (/^(INSERT INTO attendance\b|UPDATE attendance\b)/.test(sql)) {
      writes.push(params);
      return {rows: [{id: 'a', check_in: '08:00:00', check_out: stops ? '15:00:00' : null}]};
    }
    if (sql.includes('FROM attendance ')) return {rows: shift};
    if (sql.includes('FROM employee_work_areas')) return {rows: routes};
    if (sql.includes('FROM employee_registered_devices')) return {rows: [{approval_status: 'approved', device_id: 'phone'}]};
    if (sql.includes('FROM face_enrollment_requests')) return {rows: [{photo}]};
    if (sql.includes('FROM geofences')) return {rows: fences};
    if (sql.includes('FROM employee_face_templates')) {
      if (sql.includes('WHERE ft.employee_id=$1')) assert.deepEqual(params, ['e']);
      return {rows: candidates};
    }
    if (sql.includes('FROM employees')) return { rows: [{...profile}] };
    throw Error('Unexpected query ' + sql);
  };
});

for (const purpose of ['in','out']) {
  const punch = data => purpose === 'in' ? tracker.punchInAndStartTracking(user, data) : tracker.stopTrackingAndPunchOut(user, data);
  test(purpose + ' requires an approved phone, a current challenge and a live identity match', async () => {
    if (purpose === 'out') shift = [{id: 'a', check_in: '08:00:00'}];
    await assert.rejects(punch({...capture(purpose), deviceId:'other'}), /approved phone/);
    await assert.rejects(punch({...capture(purpose), proof:null, livenessVerified:true}), /scan again/i);
    const data = capture(purpose);
    await punch(data);
    assert.equal(writes.length, 1);
    assert.equal(logs.at(-1)[5], 'success');
    assert.equal(logs.at(-1)[6], 78);
    await assert.rejects(punch(data), /expired/);
    assert.equal(writes.length, 1);
  });
  test(purpose + ' blocks missing references, timeout, mismatch, and malformed responses', async () => {
    if (purpose === 'out') shift = [{id: 'a', check_in: '08:00:00'}];
    photo = null;
    await assert.rejects(punch(capture(purpose)), /register/);
    photo = reference;
    for (const result of [null, {}, {...success, live:false}, {...success, matched:false}, {...success, score:0.1}, {...success, score:NaN}]) {
      client.checkLive = async () => result;
      await assert.rejects(punch({...capture(purpose),faceDescriptor:descriptor}));
    }
    client.checkLive = async () => { throw new Error('timeout'); };
    await assert.rejects(punch(capture(purpose)), /unavailable/);
    process.env.FACE_SERVICE_URL = '';
    assert.throws(() => live.issue(purpose), /unavailable/);
    assert.equal(stops, 0);
    assert.equal(writes.length, 0);
    assert.ok(logs.every(log => log[5] !== 'success'));
  });
}

test('wrong action, duplicate frames, photo substitution and reused evidence fail', async () => {
  const data = capture('in');
  await assert.rejects(live.verify('out', data.proof, data.facePhoto, reference));
  await assert.rejects(live.verify('in', data.proof, 'other', reference));
  const same = capture('in');
  same.proof.frames.fill(same.facePhoto);
  await assert.rejects(live.verify('in', same.proof, same.facePhoto, reference));
  const fresh = capture('in');
  await live.verify('in', fresh.proof, fresh.facePhoto, reference);
  await assert.rejects(live.verify('in', {...fresh.proof, id:live.issue('in').id}, fresh.facePhoto, reference));
  assert.equal(checks, 1);
});

test('ESS verifies the signed-in employee only and never auto-enrolls', async () => {
  candidates = [];
  await assert.rejects(attendance.essFaceGeoPunch(user, {...capture('ess-in'),autoEnrolFirstTime:true}), /Register/);
  candidates = [{ ...profile, photo_data: reference }];
  client.checkLive = async req => { assert.equal(req.reference, reference); return {...success, matched:false}; };
  await assert.rejects(attendance.essFaceGeoPunch(user, capture('ess-in')), /match/);
  assert.equal(writes.length, 0);
  client.checkLive = async () => success;
  await attendance.essFaceGeoPunch(user, capture('ess-in'));
  assert.equal(writes[0][0], user.employee_id);
});

test('kiosk rejects ambiguous candidates and group photos are preview only', async () => {
  const admin = {...user, role:'Admin'};
  candidates.push({...candidates[0],id:'second'});
  await assert.rejects(attendance.kioskIdentifyAndPunch(admin,capture('kiosk')), /unclear/);
  const group = await attendance.groupPhotoIdentifyAndPunch(admin,{faces:[{descriptor}]});
  assert.equal(group.markedInCount,0);
  assert.equal(writes.length,0);
  candidates.pop();
  await attendance.kioskIdentifyAndPunch(admin,capture('kiosk'));
  assert.equal(writes.length,1);
});

test('GPS outside the fence is rejected even when accuracy is poor', async () => {
  fences = [{latitude: 19.005,longitude:73,radius_m:100}];
  await assert.rejects(attendance.essFaceGeoPunch(user, {...capture('ess-in'),accuracy:2000}), /outside/);
  assert.equal(writes.length,0);
});

test('a completed shift cannot be reopened and a missing shift cannot be closed', async () => {
  await assert.rejects(tracker.stopTrackingAndPunchOut(user,capture('out')), /No open shift/);
  shift = [{check_out:'15:00:00'}];
  await assert.rejects(tracker.punchInAndStartTracking(user,capture('in')), /already finished/);
  assert.equal(stops,0);
  assert.equal(writes.length,0);
});

test('supervisor confirmation cannot supply a match score or liveness flag in place of evidence', async () => {
  await assert.rejects(operations.supervisorScanConfirm({...user,role:'Admin'}, {employeeId:'e',matchConfidence:99,livenessVerified:true}), /scan again/i);
  assert.equal(writes.length,0);
});

test('malformed or non-finite face vectors are rejected', () => {
  for (const bad of [null,'[',[],Array(127).fill(0),Array(128).fill('1'),Array(128).fill(Infinity)]) {
    assert.equal(live.descriptor(bad),null);
  }
});

test('assigned area blocks offsite check-in, checkout and supervisor scans', async () => {
  routes = [{latitude: 19.02, longitude:73, radius_m:80}];
  shift = [{id:'open', check_in:'09:00:00'}];
  const result = await tracker.punchInAndStartTracking(user, capture('in'));
  assert.equal(result.warningCode, 'OUTSIDE_ROUTE');
  await assert.rejects(tracker.stopTrackingAndPunchOut(user,capture('out')), /work location/);
  await assert.rejects(operations.supervisorScanVerifyEmployee({...user,role:'Admin'},
    {...capture('supervisor'),employeeId:'e'}), /work location/);
  assert.equal(writes.length, 0);
  assert.equal(stops, 0);
});

test('face login validates identity before creating any session', async () => {
  const query = db.query;
  db.query = async (sql, params) => sql.includes('FROM employee_registered_devices d')
    ? {rows:[{emp_id:'e',user_id:'user'}]} : query(sql, params);
  client.checkLive = async () => ({...success, matched:false});
  await assert.rejects(tracker.fieldEmployeeFaceLogin(capture('login')), /match/);
  assert.equal(writes.length,0);
});

test('enrollment requires consent and actual server liveness', async () => {
  await assert.rejects(operations.submitFaceEnrollment(user,capture('enroll')), /accept/);
  client.checkLive = async () => ({live:false});
  await assert.rejects(operations.submitFaceEnrollment(user,{...capture('enroll'), consentAccepted:true}), /failed/);
});
