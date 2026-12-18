const chatService = require('../src/modules/chat/chat.service');
const chatRepository = require('../src/modules/chat/chat.repository');
const db = require('../src/config/database');

async function resolveTestUser(roleName, emailPref) {
  const query = `
    SELECT
      u.id AS user_id,
      u.email,
      r.name AS role_name,
      u.company_id,
      u.branch_id,
      e.id AS employee_id,
      e.employee_code,
      e.first_name,
      e.last_name
    FROM users u
    JOIN roles r ON u.role_id = r.id
    LEFT JOIN employees e ON e.user_id = u.id
    WHERE r.name ILIKE $1 AND ($2::text IS NULL OR u.email = $2)
    ORDER BY u.created_at ASC
    LIMIT 1
  `;
  const { rows } = await db.query(query, [roleName, emailPref || null]);
  if (!rows || rows.length === 0) {
    throw new Error(`TEST SETUP FAILURE: Expected test user with role '${roleName}' does not exist.`);
  }
  const u = rows[0];
  return {
    id: u.user_id,
    user_id: u.user_id,
    email: u.email,
    role: u.role_name.toUpperCase().replace(/\s+/g, '_'),
    company_id: u.company_id,
    branch_id: u.branch_id,
    employee_id: u.employee_id,
    employee_code: u.employee_code,
    first_name: u.first_name || 'Test',
    last_name: u.last_name || 'User'
  };
}

async function runRealUserRegression() {
  console.log('==================================================');
  console.log('   REAL USER CONVERSATION REGRESSION TEST SUITE   ');
  console.log('==================================================\n');

  const testUser = await resolveTestUser('Company Admin', 'companyadmin.a@test.local');
  console.log(`Using Test User: ${testUser.email} (Role: ${testUser.role})`);

  let conversation = await chatRepository.createConversation(
    { userId: testUser.id, role: testUser.role, companyId: testUser.company_id, employeeId: testUser.employee_id },
    'Real User Regression Test'
  );
  const convId = conversation.id;
  console.log(`Created Test Conversation ID: ${convId}\n`);

  const results = [];

  // TEST A: Date resolution + Entity clarification ("how many days priya is absent in august month")
  console.log('--- TEST A: Date Resolution & Multi-turn Entity Clarification ---');
  let tStart = Date.now();
  let resA1 = await chatService.handleChatMessage({
    message: 'how many days priya is absent in august month',
    conversationId: convId,
    user: testUser
  });
  let latA1 = Date.now() - tStart;
  console.log(`Query A1: "how many days priya is absent in august month" (${latA1}ms)`);
  console.log(`Response A1:\n${resA1.message}\n`);

  tStart = Date.now();
  let resA2 = await chatService.handleChatMessage({
    message: 'EMP_A004',
    conversationId: convId,
    user: testUser
  });
  let latA2 = Date.now() - tStart;
  console.log(`Query A2: "EMP_A004" (${latA2}ms)`);
  console.log(`Response A2:\n${resA2.message}\n`);

  const combinedMsgA = `${resA1.message}\n${resA2.message}`;
  const testAPassed = combinedMsgA.includes('August 2026') && !combinedMsgA.includes('August 2024');
  results.push({ name: 'Test A: August 2026 Date Resolution for EMP_A004', pass: testAPassed, latencyMs: latA1 + latA2 });

  // TEST B: Context Leakage Prevention ("what are working days in company")
  console.log('--- TEST B: Context Leakage Prevention ---');
  tStart = Date.now();
  let resB = await chatService.handleChatMessage({
    message: 'what are working days in company',
    conversationId: convId,
    user: testUser
  });
  let latB = Date.now() - tStart;
  console.log(`Query B: "what are working days in company" (${latB}ms)`);
  console.log(`Response B:\n${resB.message}\n`);
  const testBPassed = !resB.message.includes('EMP_A004') && !resB.message.includes('Priya');
  results.push({ name: 'Test B: Context Leakage Prevention for Independent Query', pass: testBPassed, latencyMs: latB });

  // TEST C: Salary Components ("what are the salary components")
  console.log('--- TEST C: Salary Components Intent ---');
  tStart = Date.now();
  let resC = await chatService.handleChatMessage({
    message: 'what are the salary components',
    conversationId: convId,
    user: testUser
  });
  let latC = Date.now() - tStart;
  console.log(`Query C: "what are the salary components" (${latC}ms)`);
  console.log(`Response C:\n${resC.message}\n`);
  const testCPassed = resC.message.includes('Salary Components') || resC.message.includes('Basic Salary');
  results.push({ name: 'Test C: GET_SALARY_COMPONENTS', pass: testCPassed, latencyMs: latC });

  // TEST D: Payroll History ("give all payrolls of 2026")
  console.log('--- TEST D: Payroll History Intent ---');
  tStart = Date.now();
  let resD = await chatService.handleChatMessage({
    message: 'give all payrolls of 2026',
    conversationId: convId,
    user: testUser
  });
  let latD = Date.now() - tStart;
  console.log(`Query D: "give all payrolls of 2026" (${latD}ms)`);
  console.log(`Response D:\n${resD.message}\n`);
  const testDPassed = resD.message.includes('2026') || resD.message.includes('Gross Payout');
  results.push({ name: 'Test D: GET_PAYROLL_HISTORY', pass: testDPassed, latencyMs: latD });

  // TEST E: Employee Count (Count-First vs Department Breakdown)
  console.log('--- TEST E: Employee Count Intent ---');
  tStart = Date.now();
  let resE1 = await chatService.handleChatMessage({
    message: 'how many active employees are there',
    conversationId: convId,
    user: testUser
  });
  let latE1 = Date.now() - tStart;
  console.log(`Query E1: "how many active employees are there" (${latE1}ms)`);
  console.log(`Response E1:\n${resE1.message}\n`);
  const testE1Passed = resE1.message.includes('active employees in the company') && resE1.message.includes('Employee Count by Department');
  results.push({ name: 'Test E1: TOTAL_EMPLOYEE_COUNT Count-First Answer', pass: testE1Passed, latencyMs: latE1 });

  tStart = Date.now();
  let resE2 = await chatService.handleChatMessage({
    message: 'how many active employees in each department',
    conversationId: convId,
    user: testUser
  });
  let latE2 = Date.now() - tStart;
  console.log(`Query E2: "how many active employees in each department" (${latE2}ms)`);
  console.log(`Response E2:\n${resE2.message}\n`);
  const testE2Passed = resE2.message.includes('Employee Count by Department') && resE2.message.includes('|');
  results.push({ name: 'Test E2: DEPARTMENT_HEADCOUNT Table Breakdown', pass: testE2Passed, latencyMs: latE2 });

  // SUMMARY & LATENCY REPORT
  console.log('==================================================');
  console.log('                  SUMMARY REPORT                  ');
  console.log('==================================================');
  let allPass = true;
  for (const r of results) {
    const status = r.pass ? 'PASS [✓]' : 'FAIL [✗]';
    if (!r.pass) allPass = false;
    console.log(`${status} - ${r.name} (${r.latencyMs}ms)`);
  }
  console.log('\nOverall Result:', allPass ? 'ALL TESTS PASSED [✓]' : 'SOME TESTS FAILED [✗]');

  process.exit(allPass ? 0 : 1);
}

runRealUserRegression().catch(err => {
  console.error('Test Execution Error:', err);
  process.exit(1);
});
