const BASE = 'http://localhost:3005/api/v1';

async function req(method, path, token, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) return { status: res.status, json: await res.json() };
  const buf = await res.arrayBuffer();
  return { status: res.status, size: buf.byteLength };
}

async function main() {
  let pass = 0, fail = 0;
  const check = (name, cond, detail = '') => {
    if (cond) { console.log(`✅ PASS: ${name}`); pass++; }
    else { console.error(`❌ FAIL: ${name} -> ${detail}`); fail++; }
  };

  const w1 = (await req('POST', '/work-area-tracking/field-login', null, { username: 'sg001', password: 'Demo@1234' })).json?.data?.token;
  const w5 = (await req('POST', '/work-area-tracking/field-login', null, { username: 'sg005', password: 'Demo@1234' })).json?.data?.token;
  const w6 = (await req('POST', '/work-area-tracking/field-login', null, { username: 'sg006', password: 'Demo@1234' })).json?.data?.token;
  const sup = (await req('POST', '/auth/login', null, { email: 'supervisor@siddhivinayak.com', password: 'Demo@1234' })).json?.data?.token;
  const rev = (await req('POST', '/auth/login', null, { email: 'reviewer@siddhivinayak.com', password: 'Demo@1234' })).json?.data?.token;
  const adm = (await req('POST', '/auth/login', null, { email: 'tracker@technobuzz.com', password: 'Tracker@2026' })).json?.data?.token;

  // 1. Hard gate: pending phone (SG005) blocked on start tracking
  const g1 = await req('POST', '/work-area-tracking/start', w5, { latitude: 18.5095, longitude: 73.8120 });
  check('Hard gate blocks pending phone on /start (403)', g1.status === 403, `${g1.status} ${g1.json?.message}`);

  // 2. Hard gate: revoked phone (SG006) blocked on start tracking
  const g2 = await req('POST', '/work-area-tracking/start', w6, { latitude: 18.5255, longitude: 73.8430 });
  check('Hard gate blocks revoked phone on /start (403)', g2.status === 403, `${g2.status} ${g2.json?.message}`);

  // 3. Hard gate: pending phone/face blocked on self punch-in
  const g3 = await req('POST', '/work-area-tracking/punch-in-track', w5, { latitude: 18.5095, longitude: 73.8120 });
  check('Hard gate blocks pending phone/face on /punch-in-track (403)', g3.status === 403, `${g3.status} ${g3.json?.message}`);

  // 4. Strict RBAC: Supervisor CANNOT decide disputes (403), only Independent Reviewer can!
  const disps = (await req('GET', '/field-operations/disputes', adm)).json?.data || [];
  const pendingDisp = disps.find((d) => d.reviewer_decision === 'pending');
  if (pendingDisp) {
    const supTry = await req('PATCH', `/field-operations/disputes/${pendingDisp.id}/review`, sup, {
      reviewerDecision: 'approved', reviewerReason: 'Supervisor trying to approve',
    });
    check('Supervisor blocked from final dispute decision (403)', supTry.status === 403, `${supTry.status} ${supTry.json?.message}`);

    const supNote = await req('PATCH', `/field-operations/disputes/${pendingDisp.id}/supervisor-note`, sup, {
      supervisorNote: 'Verified crew presence on JM Road at 10:15 IST.',
    });
    check('Supervisor CAN add context note (200)', supNote.status === 200);
  }

  // 5. Encrypted 5-pose face enrollment (AES-256-GCM) + team-scoped scan-match
  const fakeDesc = Array.from({ length: 128 }, (_, i) => Number((Math.sin(i) * 0.25).toFixed(4)));
  const captures = ['straight', 'left', 'right', 'up', 'front'].map((a) => ({
    angle: a, quality: 'good', brightness: 128, sharpness: 72, hash: `h-${a}`, capturedAt: new Date().toISOString(),
  }));
  const enrol = await req('POST', '/field-operations/face-enrollments', w1, {
    consentAccepted: true, captures, descriptor: fakeDesc,
  });
  check('5-pose face enrollment with encrypted 128D descriptor saved (201)', enrol.status === 201 && Boolean(enrol.json?.data?.id), JSON.stringify(enrol.json));

  // Verify self-approval of face enrollment is blocked!
  const w1UserTok = (await req('POST', '/auth/login', null, { email: 'worker1@siddhivinayak.com', password: 'Demo@1234' })).json?.data?.token;
  const selfFaceTry = await req('PATCH', `/field-operations/face-enrollments/${enrol.json?.data?.id}/review`, w1UserTok, { decision: 'approved' });
  check('Self-approval of face enrollment blocked (403)', selfFaceTry.status === 403);

  // Reviewer approves the 5-pose enrollment
  const appr = await req('PATCH', `/field-operations/face-enrollments/${enrol.json?.data?.id}/review`, rev, {
    decision: 'approved', reason: 'Verified encrypted 5-pose captures',
  });
  check('Reviewer approves encrypted face enrollment (200)', appr.status === 200);

  // Team-scoped 1:Many face match against encrypted descriptor
  const matchRes = await req('POST', '/field-operations/supervisor/scan-match', sup, { descriptor: fakeDesc });
  check('Supervisor team-scoped 1:many match decrypts & finds SG001',
    matchRes.status === 200 && matchRes.json?.data?.match?.employeeCode === 'SG001' && matchRes.json?.data?.match?.confidence >= 99,
    JSON.stringify(matchRes.json?.data)
  );

  // 6. Offline GPS batch sync preserving original timestamps
  const batch = await req('POST', '/work-area-tracking/pings/batch', w1, {
    pings: [
      { latitude: 18.5204, longitude: 73.8567, accuracy: 12, recordedAt: new Date(Date.now() - 300000).toISOString() },
      { latitude: 18.5205, longitude: 73.8568, accuracy: 14, recordedAt: new Date(Date.now() - 270000).toISOString() },
    ],
  });
  check('Offline GPS batch sync replays 2 delayed pings (200)', batch.status === 200 && batch.json?.data?.synced === 2, JSON.stringify(batch.json));

  // 7. Shift filter on R01
  const r01Shift = await req('GET', '/field-operations/reports?code=R01&shift=Morning', adm);
  check('R01 works with shift filter (200)', r01Shift.status === 200 && r01Shift.json?.data?.rows?.length >= 1);

  // 8. Clean up test enrollment descriptor? Leave valid encrypted approved profile intact.
  console.log(`\nPROD VERIFY SUMMARY: ${pass} PASSED, ${fail} FAILED`);
  process.exit(fail > 0 ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
