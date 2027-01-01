const db = require('../../config/database');
const bcrypt = require('bcrypt');
const AppError = require('../../utils/AppError');
const { normalizeRole, isSuperAdmin, isBranchAdmin, isTrackerAdmin, isCompanyAdmin } = require('../../utils/roleUtils');

function scopeFor(user) {
  const role = normalizeRole(user.role);
  const granted = user.has_tracker_admin_access;
  if (isSuperAdmin(role)) return { company: null, branch: null, admin: true };
  const company = granted ? user.tracker_company_id || user.assigned_company_id || user.company_id
    : isTrackerAdmin(role) ? user.assigned_company_id || user.company_id : user.company_id;
  const branch = granted ? user.tracker_branch_id : isTrackerAdmin(role) ? user.assigned_branch_id
    : isBranchAdmin(role) ? user.branch_id : null;
  if (!company || (isBranchAdmin(role) && !granted && !branch)) {
    throw new AppError('Please set up your company and branch access first.', 403);
  }
  return { company, branch: branch || null,
    admin: !!(granted || isTrackerAdmin(role) || isCompanyAdmin(role) || role === 'BRANCH_ADMIN') };
}

function inScope(scope, route) {
  return (!scope.company || route.company_id === scope.company) &&
    (!scope.branch || !route.branch_id || route.branch_id === scope.branch);
}

function canEdit(scope, route) {
  return scope.admin && inScope(scope, route) && (!scope.branch || route.branch_id === scope.branch);
}

function validId(value) {
  if (typeof value !== 'string' || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value)) {
    throw new AppError('Select a valid route, company or employee.', 400);
  }
  return value.toLowerCase();
}

function selectedIds(ids) {
  if (!Array.isArray(ids) || !ids.length) throw new AppError('Select routes and employees.', 400);
  return [...new Set(ids.map(validId))].sort();
}

const columns = 'route_name, route_color, description, latitude, longitude, radius_m, route_type, coverage_mode, path_points, waypoints';
const fields = columns.split(', ');

function shapeValues(item) {
  return [item.routeName, item.routeColor, item.description, item.lat, item.lng, item.rad, item.routeType,
    item.coverageMode, JSON.stringify(item.pathPoints), JSON.stringify(item.waypoints)];
}

// Only group exact copies of old employee routes. Never combine different streets on code alone.
function legacyKey(r) {
  return JSON.stringify([r.company_id, r.branch_id, ...fields.map(key => r[key])]);
}

module.exports = ({ ensureWorkAreaTrackingSchema, buildTenantFilter, validateRouteItem, listRoutes }) => {
  // Share a per-account retry budget across both delete endpoints on this server.
  const attempts = new Map();
  async function verifyDeletePassword(user, password) {
    if (!canManage(user)) throw new AppError('Only admins can delete routes.', 403);
    if (typeof password !== 'string' || !password.length || password.length > 1024) {
      throw new AppError('Enter your admin password.', 400);
    }
    let entry = attempts.get(user.id);
    if (!entry) {
      entry = { count: 0 };
      attempts.set(user.id, entry);
      setTimeout(() => {
        if (attempts.get(user.id) === entry) attempts.delete(user.id);
      }, 5 * 60 * 1000).unref();
    }
    if (entry.count >= 5) throw new AppError('Too many attempts. Try again in 5 minutes.', 429);
    entry.count++;
    const { rows: [account] } = await db.query(
      'SELECT password_hash FROM users WHERE id = $1 AND is_active AND deleted_at IS NULL', [user.id]);
    if (!account?.password_hash || !(await bcrypt.compare(password, account.password_hash))) {
      throw new AppError('Incorrect admin password. The route was not deleted.', 403);
    }
    attempts.delete(user.id);
  }

  async function write(user, action) {
    const scope = scopeFor(user);
    if (!scope.admin) throw new AppError('Only admins can manage routes.', 403);
    await ensureWorkAreaTrackingSchema();
    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('tracker.route_actor',$1,true)",[user.id]);
      const result = await action(client, scope);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      if (err.constraint === 'work_route_code_idx') {
        throw new AppError('That code is in use. Choose the existing route or give this one another code.', 409);
      }
      throw err;
    } finally {
      client.release();
    }
  }

  async function list(user) {
    const scope = scopeFor(user);
    await ensureWorkAreaTrackingSchema();
    const [defs, companies, assignments] = await Promise.all([
      db.query(`SELECT d.*, b.branch_name FROM work_route_definitions d
        LEFT JOIN branches b ON b.id = d.branch_id
        WHERE ($1::uuid IS NULL OR d.company_id = $1)
          AND ($2::uuid IS NULL OR d.branch_id IS NULL OR d.branch_id = $2)`, [scope.company, scope.branch]),
      db.query('SELECT id, name FROM companies WHERE deleted_at IS NULL AND ($1::uuid IS NULL OR id = $1) ORDER BY name', [scope.company]),
      listRoutes(user)
    ]);
    const catalog = new Map(defs.rows.map(d => [d.id, { ...d, editable: canEdit(scope, d), assignmentIds: [] }]));
    const visibleAssignments = [];
    for (const row of assignments) {
      if (!inScope(scope, row)) continue;
      const key = row.route_definition_id || legacyKey(row);
      if (!catalog.has(key)) {
        if (row.route_definition_id) continue;
        const shape = Object.fromEntries(fields.map(field => [field, row[field]]));
        catalog.set(key, { ...shape, id: row.id, company_id: row.company_id, branch_id: row.branch_id,
          branch_name: row.branch_name, legacy: true, editable: canEdit(scope, row), assignmentIds: [] });
      }
      catalog.get(key).assignmentIds.push(row.id);
      visibleAssignments.push(row);
    }
    return { definitions: [...catalog.values()], assignments: visibleAssignments, companies: companies.rows,
      admin: scope.admin, branchId: scope.branch };
  }

  async function insertDefinition(client, user, location, item) {
    const { rows } = await client.query(
      `INSERT INTO work_route_definitions (company_id, branch_id, created_by, ${columns})
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13::jsonb) RETURNING *`,
      [location.company_id, location.branch_id, user.id, ...shapeValues(item)]);
    return rows[0];
  }

  // Link pre-catalog routes only on a deliberate edit or assignment. This preserves
  // every old attendance, roster and ride reference and keeps reads side-effect free.
  async function resolve(client, user, scope, id, edited) {
    validId(id);
    const found = await client.query('SELECT * FROM work_route_definitions WHERE id = $1 FOR UPDATE', [id]);
    const current = found.rows[0];
    if (current) {
      if (!inScope(scope, current)) throw new AppError('Route unavailable.', 404);
      return current;
    }
    const args = [id];
    const conditions = buildTenantFilter(user, 'e', args);
    const old = await client.query(
      `SELECT w.* FROM employee_work_areas w JOIN employees e ON e.id = w.employee_id
       JOIN employee_work_areas source ON source.id = $1 AND source.company_id = w.company_id
         AND source.branch_id IS NOT DISTINCT FROM w.branch_id AND source.route_name = w.route_name
       WHERE w.is_active AND w.route_definition_id IS NULL AND ${conditions.join(' AND ')}
       ORDER BY w.id FOR UPDATE OF w`, args);
    const source = old.rows.find(r => r.id === id);
    if (!source || !canEdit(scope, source)) throw new AppError('Route changed or unavailable. Refresh routes.', 409);
    const copies = old.rows.filter(r => legacyKey(r) === legacyKey(source));
    const route = await insertDefinition(client, user, source, edited || validateRouteItem(source));
    await client.query('UPDATE employee_work_areas SET route_definition_id = $1 WHERE id = ANY($2::uuid[])',
      [route.id, copies.map(r => r.id)]);
    return route;
  }

  async function save(user, id, data) {
    return write(user, async (client, scope) => {
      const item = validateRouteItem(data);
      if (/^l[0-9]+$/i.test(item.routeName)) item.routeName = item.routeName.toUpperCase();
      if (item.rad > 20000 || item.waypoints.some(w => !Number.isInteger(w.radius_m) ||
          Math.abs(w.latitude) > 90 || Math.abs(w.longitude) > 180)) {
        throw new AppError('Check the route distance and stop coordinates.', 400);
      }
      if (!id) {
        const company = validId(scope.company || data.companyId);
        const exists = await client.query('SELECT id FROM companies WHERE id = $1 AND deleted_at IS NULL', [company]);
        if (!exists.rowCount) throw new AppError('Choose an active company.', 400);
        const previous = await client.query(
          `SELECT 1 FROM employee_work_areas WHERE company_id = $1 AND branch_id IS NOT DISTINCT FROM $2::uuid
           AND is_active AND route_definition_id IS NULL AND upper(btrim(route_name)) = upper($3) LIMIT 1`,
          [company, scope.branch, item.routeName]);
        if (previous.rowCount) throw new AppError('That route already exists. Select it from the route list.', 409);
        return insertDefinition(client, user, { company_id: company, branch_id: scope.branch }, item);
      }
      const route = await resolve(client, user, scope, id, item);
      if (!canEdit(scope, route)) throw new AppError('Only the owning admin can edit this route.', 403);
      const { rows } = await client.query(
        `UPDATE work_route_definitions SET (${columns}) = ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb),
          updated_at = NOW() WHERE id = $11 RETURNING *`, [...shapeValues(item), route.id]);
      await client.query(
        `UPDATE employee_work_areas w SET (${columns}) = (SELECT ${columns} FROM work_route_definitions WHERE id = $1),
          updated_at = NOW() WHERE w.route_definition_id = $1 AND w.is_active`, [route.id]);
      return rows[0];
    });
  }

  // The browser reads KML locally. Accept only street data, never a file, URL or employee assignment.
  async function importDefinitions(user, data) {
    return write(user, async (client, scope) => {
      const { companyId, radiusM, routes } = data || {};
      const company = validId(companyId);
      if (scope.company && scope.company !== company) throw new AppError('Company unavailable.', 403);
      if (!Array.isArray(routes) || !routes.length || routes.length > 500) {
        throw new AppError('Choose between 1 and 500 routes per upload.', 400);
      }
      if (!Number.isInteger(radiusM) || radiusM < 20 || radiusM > 20000) {
        throw new AppError('Use a GPS distance of 20 to 20,000 whole meters.', 400);
      }
      const names = new Set();
      let points = 0;
      const batch = routes.map((row, index) => {
        const code = typeof row?.routeName === 'string' ? row.routeName.trim() : '';
        if (!code || code.length > 255 || /[<>\x00-\x1f]/.test(code) || !Array.isArray(row.pathPoints)) {
          throw new AppError(`Check the code and streets for route ${index + 1}.`, 400);
        }
        const key = code.toUpperCase();
        if (names.has(key)) throw new AppError(`Duplicate code ${code}. Use each code once.`, 409);
        names.add(key);
        points += row.pathPoints.length;
        if (points > 100000) throw new AppError('Split files above 100,000 coordinates into smaller uploads.', 400);
        const item = validateRouteItem({
          routeName: /^l[0-9]+$/i.test(code) ? key : code, routeColor: row.routeColor,
          routeType: 'path', coverageMode: 'on_route', radiusM, pathPoints: row.pathPoints
        });
        return { name: item.routeName, color: item.routeColor, lat: item.lat, lng: item.lng, points: item.pathPoints };
      });
      const exists = await client.query('SELECT id FROM companies WHERE id = $1 AND deleted_at IS NULL', [company]);
      if (!exists.rowCount) throw new AppError('Choose an active company.', 400);
      const conflict = await client.query(
        `SELECT route_name FROM (
           SELECT route_name FROM work_route_definitions
             WHERE company_id = $1 AND branch_id IS NOT DISTINCT FROM $2::uuid
           UNION ALL
           SELECT route_name FROM employee_work_areas
             WHERE company_id = $1 AND branch_id IS NOT DISTINCT FROM $2::uuid
               AND is_active AND route_definition_id IS NULL
         ) existing WHERE upper(btrim(route_name)) = ANY($3::text[]) LIMIT 1`,
        [company, scope.branch, [...names]]);
      if (conflict.rowCount) throw new AppError(`Route ${conflict.rows[0].route_name} already exists. Rename or deselect it.`, 409);

      const result = await client.query(
        `INSERT INTO work_route_definitions (company_id, branch_id, created_by, ${columns})
         SELECT $1, $2, $3, name, color, NULL, lat, lng, $4, 'path', 'on_route', points, '[]'::jsonb
         FROM jsonb_to_recordset($5::jsonb) AS r(name text, color text, lat numeric, lng numeric, points jsonb)
         RETURNING id`, [company, scope.branch, user.id, radiusM, JSON.stringify(batch)]);
      return { routeIds: result.rows.map(r => r.id) };
    });
  }

  async function assign(user, data) {
    const ids = selectedIds(data.routeIds);
    const employeeIds = selectedIds(data.employeeIds);
    return write(user, async (client, scope) => {
      const args = [employeeIds];
      const conditions = buildTenantFilter(user, 'e', args);
      const employees = await client.query(
        `SELECT e.id, e.company_id, e.branch_id FROM employees e
         WHERE e.id = ANY($1::uuid[]) AND e.status = 'active' AND ${conditions.join(' AND ')}
         ORDER BY e.id FOR UPDATE`, args);
      if (employees.rowCount !== employeeIds.length) throw new AppError('An employee is unavailable. Refresh the list.', 409);
      let added = 0;
      const routeIds = [];
      for (const id of ids) {
        const route = await resolve(client, user, scope, id);
        if (employees.rows.some(e => !inScope(scope, e) || e.company_id !== route.company_id ||
            (route.branch_id && e.branch_id !== route.branch_id))) {
          throw new AppError('Choose employees from the same company and branch as the route.', 403);
        }
        routeIds.push(route.id);
        // Reuse an inactive assignment when available, keeping its zone, ward and roster ID.
        const restored = await client.query(
          `UPDATE employee_work_areas w SET is_active = true, updated_at = NOW(),
             (${columns}) = (SELECT ${columns} FROM work_route_definitions WHERE id = $1)
           WHERE w.id IN (
             SELECT DISTINCT ON (old.employee_id) old.id FROM employee_work_areas old
             JOIN employees e ON e.id = old.employee_id AND old.branch_id IS NOT DISTINCT FROM e.branch_id
             WHERE old.employee_id = ANY($2::uuid[]) AND old.route_definition_id = $1 AND NOT old.is_active
               AND NOT EXISTS (SELECT 1 FROM employee_work_areas a WHERE a.employee_id = old.employee_id
                 AND a.route_definition_id = $1 AND a.is_active)
             ORDER BY old.employee_id, old.updated_at DESC
           )`, [route.id, employeeIds]);
        added += restored.rowCount;
        const result = await client.query(
          `INSERT INTO employee_work_areas (employee_id, company_id, branch_id, created_by, route_definition_id, ${columns})
           SELECT e.id, e.company_id, e.branch_id, $3, d.id, ${fields.map(key => 'd.' + key).join(', ')}
           FROM employees e CROSS JOIN work_route_definitions d
           WHERE d.id = $1 AND e.id = ANY($2::uuid[]) AND NOT EXISTS (
             SELECT 1 FROM employee_work_areas w WHERE w.employee_id = e.id AND w.is_active AND w.route_definition_id = d.id
           )`, [route.id, employeeIds, user.id]);
        added += result.rowCount;
      }
      return { added, routeIds };
    });
  }

  async function unassign(user, id, assignmentId) {
    return write(user, async (client, scope) => {
      const route = await resolve(client, user, scope, id);
      const args = [validId(assignmentId), route.id, scope.branch];
      const conditions = buildTenantFilter(user, 'e', args);
      const result = await client.query(
        `UPDATE employee_work_areas w SET is_active = false, updated_at = NOW()
         FROM employees e WHERE w.id = $1 AND w.route_definition_id = $2 AND w.is_active AND e.id = w.employee_id
         AND ($3::uuid IS NULL OR w.branch_id = $3)
         AND ${conditions.join(' AND ')}
         RETURNING w.id`, args);
      if (!result.rowCount) throw new AppError('Assignment unavailable. Refresh the route list and try again.', 409);
      return { id: route.id };
    });
  }

  async function remove(user, id, password) {
    await verifyDeletePassword(user, password);
    return write(user, async (client, scope) => {
      const route = await resolve(client, user, scope, id);
      if (!canEdit(scope, route)) throw new AppError('Only the owning admin can delete this route.', 403);
      const result = await client.query(
        `DELETE FROM work_route_definitions WHERE id = $1 AND NOT EXISTS
          (SELECT 1 FROM employee_work_areas WHERE route_definition_id = $1 AND is_active)`, [route.id]);
      if (!result.rowCount) throw new AppError('Remove all employee assignments before deleting this route.', 409);
    });
  }

  // Pre-catalog routes are employee records. Retire them without erasing tracking history.
  async function removeLegacy(user, id, password) {
    await verifyDeletePassword(user, password);
    return write(user, async (client, scope) => {
      const args = [validId(id), scope.company, scope.branch];
      const conditions = buildTenantFilter(user, 'e', args);
      const result = await client.query(
        `UPDATE employee_work_areas w SET is_active = false, updated_at = NOW()
         FROM employees e WHERE w.id = $1 AND w.route_definition_id IS NULL AND w.is_active
           AND ($2::uuid IS NULL OR w.company_id = $2) AND ($3::uuid IS NULL OR w.branch_id = $3)
           AND e.id = w.employee_id AND ${conditions.join(' AND ')}`, args);
      if (!result.rowCount) throw new AppError('Route not found.', 404);
      return { id };
    });
  }

  function canManage(user) {
    try { return scopeFor(user).admin; } catch { return false; }
  }
  return { list, save, importDefinitions, assign, unassign, remove, removeLegacy, canManage };
};
