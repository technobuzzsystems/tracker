const router = require('express').Router();
const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const wrap = require('../../utils/catchAsync');
const { isSuperAdmin } = require('../../utils/roleUtils');
const integrity = require('./integrity');

router.get(
  '/context',
  wrap(async (req, res) => {
    await integrity.ensure();
    const user = req.user;
    const { rows } = await db.query(
      'SELECT id,name FROM companies WHERE deleted_at IS NULL AND ($1 OR id=$2) ORDER BY name',
      [isSuperAdmin(user.role), user.company_id || null],
    );
    res.json({ companies: rows, admin: integrity.admin(user), fields: integrity.fields });
  }),
);
router.get(
  '/policy',
  wrap(async (req, res) => {
    const [company] = integrity.scope(req.user, req.query.company);
    res.json(await integrity.policy(company));
  }),
);
router.put(
  '/policy',
  wrap(async (req, res) => {
    if (!integrity.admin(req.user)) throw new AppError('Administrator access required.', 403);
    const [company] = integrity.scope(req.user, req.body.company);
    const settings = integrity.validate(req.body.settings);
    await integrity.transaction(async (c) => {
      await c
        .query('SELECT id FROM companies WHERE id=$1 AND deleted_at IS NULL FOR UPDATE', [company])
        .then((result) => {
          if (!result.rowCount) throw new AppError('Company not found.', 404);
        });
      const old = await c.query('SELECT settings FROM field_integrity_policy WHERE company_id=$1', [company]);
      await c.query(
        `INSERT INTO field_integrity_policy(company_id,settings,updated_by) VALUES($1,$2,$3)
      ON CONFLICT(company_id) DO UPDATE SET settings=$2,updated_by=$3,updated_at=now()`,
        [company, settings, req.user.id],
      );
      await integrity.audit(
        c,
        company,
        null,
        req.user,
        'settings',
        'Company attendance policy',
        old.rows[0]?.settings || null,
        settings,
      );
    });
    integrity.cache.delete(company);
    res.json(settings);
  }),
);
router.get(
  '/shifts',
  wrap(async (req, res) => {
    await integrity.ensure();
    const [company, supervisor] = integrity.scope(req.user, req.query.company);
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const { rows } = await db.query(
      `SELECT a.id,a.employee_id,a.date::text AS day,a.field_version,a.field_state,
    a.field_flags,a.check_in,a.check_out,a.work_hours,a.field_summary->>'insideMinutes' inside,
    a.field_summary->>'unknownMinutes' unknown,e.employee_code,concat_ws(' ',e.first_name,e.last_name) employee,
    concat_ws(' ',u.first_name,u.last_name) supervisor,count(*) OVER() total,
    (SELECT string_agg(DISTINCT w.route_name,', ') FROM employee_work_areas w WHERE w.employee_id=e.id AND w.is_active) routes
    FROM attendance a JOIN employees e ON a.employee_id=e.id LEFT JOIN users u ON e.created_by=u.id
    WHERE a.field_state IS NOT NULL AND a.deleted_at IS NULL AND e.company_id=$1 AND e.deleted_at IS NULL
      AND ($2::uuid IS NULL OR e.created_by=$2) AND ($3::date IS NULL OR a.date=$3)
      AND ($4='all' OR ($4='review' AND a.field_state IN ('pending_review','incomplete','escalated','tracking_pending')) OR a.field_state=$4)
      AND concat_ws(' ',e.employee_code,e.first_name,e.last_name,u.first_name,u.last_name) ILIKE $5
    ORDER BY (a.field_state='escalated') DESC,a.date DESC,e.employee_code,a.id LIMIT 40 OFFSET $6`,
      [
        company,
        supervisor,
        req.query.date || null,
        req.query.state || 'review',
        '%' + String(req.query.search || '').slice(0, 100) + '%',
        (page - 1) * 40,
      ],
    );
    res.json({ rows, total: Number(rows[0]?.total || 0) });
  }),
);
router.get(
  '/shifts/:id',
  wrap(async (req, res) => {
    await integrity.ensure();
    const [company, sup] = integrity.scope(req.user, req.query.company);
    const {
      rows: [a],
    } = await db.query(
      `SELECT a.*,a.date::text work_date,e.company_id,concat_ws(' ',e.first_name,e.last_name) employee
    FROM attendance a JOIN employees e ON e.id=a.employee_id WHERE a.id=$1 AND e.company_id=$2
    AND ($3::uuid IS NULL OR e.created_by=$3) AND a.field_state IS NOT NULL AND a.deleted_at IS NULL`,
      [req.params.id, company, sup],
    );
    if (!a) throw new AppError('Shift not found.', 404);
    const { rows: history } = await db.query(
      `SELECT h.*,concat_ws(' ',u.first_name,u.last_name) reviewer FROM field_integrity_audit h
    LEFT JOIN users u ON u.id=h.actor WHERE attendance_id=$1 ORDER BY h.id DESC`,
      [a.id],
    );
    const { rows: exits } = await db.query(
      `SELECT x.exit_time,x.return_time,x.reason_category,x.reason_remarks FROM work_area_exits x
    JOIN work_area_tracking_sessions s ON s.id=x.session_id WHERE s.employee_id=$1 AND s.tracking_date=$2 ORDER BY x.exit_time`,
      [a.employee_id, a.work_date],
    );
    const { rows: trail } = await db.query(
      `SELECT l.latitude::float8 lat,l.longitude::float8 lng,l.recorded_at,l.is_reliable,l.is_outside,l.is_delayed_sync
    FROM employee_location_logs l JOIN work_area_tracking_sessions s ON s.id=l.session_id
    WHERE s.employee_id=$1 AND s.tracking_date=$2 ORDER BY l.recorded_at`,
      [a.employee_id, a.work_date],
    );
    const summary =
      a.field_summary ||
      (a.check_in
        ? await integrity.summarize(db, a)
        : { creditMinutes: 0, flags: a.field_flags, intervals: [] });
    const { rows: routeChanges } = await db.query(
      `SELECT h.effective_at,h.revision,concat_ws(' ',u.first_name,u.last_name) actor,
          ARRAY(SELECT x->>'route_name' FROM jsonb_array_elements(h.routes) x ORDER BY x->>'route_name') codes
        FROM tracking_route_history h JOIN work_area_tracking_sessions s ON s.id=h.session_id
        LEFT JOIN users u ON h.changed_by=u.id
        WHERE s.employee_id=$1 AND s.tracking_date=$2 ORDER BY h.effective_at,h.revision`,[a.employee_id,a.work_date]);
    res.json({
      routeChanges,
      id: a.id,
      name: a.employee,
      day: a.work_date,
      policy: a.field_policy,
      shift: integrity.snapshot(a),
      summary,
      inPhoto: a.check_in_photo,
      outPhoto: a.check_out_photo,
      history,
      exits,
      trail,
    });
  }),
);
router.post(
  '/shifts/:id',
  wrap(async (req, res) => {
    await integrity.ensure();
    res.json(await integrity.review(req.user, req.params.id, req.body));
  }),
);
module.exports = router;
