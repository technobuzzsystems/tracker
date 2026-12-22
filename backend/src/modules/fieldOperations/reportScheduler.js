const moment = require('moment-timezone');
const db = require('../../config/database');
const fieldOpsService = require('./fieldOperations.service');

const TZ = process.env.TZ || 'Asia/Kolkata';
let timer = null;

async function alreadyRan(slot, workDate) {
  const { rows } = await db.query(
    `SELECT id FROM report_schedule_runs WHERE schedule_slot = $1 AND work_date = $2::date LIMIT 1`,
    [slot, workDate]
  );
  return rows.length > 0;
}

async function runSlotForAllCompanies(slot, workDate) {
  const { rows: companies } = await db.query(
    `SELECT id FROM companies WHERE deleted_at IS NULL AND COALESCE(is_active, true) = true`
  );
  for (const c of companies) {
    try {
      await fieldOpsService.runReportSchedule(
        { id: null, role: 'SUPER_ADMIN', company_id: c.id },
        { scheduleSlot: slot, workDate }
      );
      console.log(`[IST ReportScheduler] Auto-executed ${slot} for ${workDate} (company ${c.id})`);
    } catch (err) {
      console.warn(`[IST ReportScheduler] Failed ${slot}:`, err.message);
    }
  }
}

async function tick() {
  try {
    const now = moment().tz(TZ);
    const hhmm = now.format('HH:mm');
    const today = now.format('YYYY-MM-DD');

    // PDF Page 9 Default Schedule (India Standard Time)
    if (hhmm === '08:15' && !(await alreadyRan('start_plus_15', today))) {
      await runSlotForAllCompanies('start_plus_15', today);
    }
    if (hhmm === '16:45' && !(await alreadyRan('close_plus_15', today))) {
      await runSlotForAllCompanies('close_plus_15', today);
    }
    if (hhmm === '06:00' && !(await alreadyRan('next_day_0600', today))) {
      const yesterday = now.clone().subtract(1, 'day').format('YYYY-MM-DD');
      await runSlotForAllCompanies('next_day_0600', yesterday);
    }
    if (now.isoWeekday() === 1 && hhmm === '06:30' && !(await alreadyRan('weekly', today))) {
      await runSlotForAllCompanies('weekly', today);
    }
    if (now.date() === 1 && hhmm === '07:00' && !(await alreadyRan('monthly', today))) {
      await runSlotForAllCompanies('monthly', today);
    }
  } catch (err) {
    console.warn('[IST ReportScheduler] Tick warning:', err.message);
  }
}

function startReportScheduler() {
  if (timer) return;
  console.log('[IST ReportScheduler] Started automatic report schedule monitor (Asia/Kolkata)');
  timer = setInterval(tick, 60 * 1000);
}

function stopReportScheduler() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

module.exports = { startReportScheduler, stopReportScheduler, tick };
