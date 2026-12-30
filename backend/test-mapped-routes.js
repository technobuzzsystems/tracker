// Run with node --test backend/test-mapped-routes.js. Database calls are local fixtures.
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const dbPath = require.resolve('./src/config/database');
const db = {};
require.cache[dbPath] = { exports: db, loaded: true, id: dbPath, filename: dbPath };
const tracker = require('./src/modules/workAreaTracking/workAreaTracking.service');
const employee = { id: 'emp', company_id: 'company', branch_id: 'office' };
const admin = { id: 'admin', role: 'TRACKER_ADMIN', assigned_company_id: 'company', assigned_branch_id: 'office' };
const route = {
  employeeId: employee.id, routeName: 'L96', routeColor: '#269647', radiusM: 20, routeType: 'path',
  pathPoints: [
    { lat: 18, lng: 73 }, { lat: 18, lng: 73.004 },
    { lat: 18.004, lng: 73, breakBefore: true }, { lat: 18.004, lng: 73.004 }
  ]
};

let saved;
beforeEach(() => {
  saved = [];
  db.query = async (query, params) => {
    const sql = query.trim();
    if (/^(CREATE|ALTER|INSERT INTO roles|SELECT id FROM roles)/.test(sql)) return { rows: [] };
    if (sql.includes('FROM employees WHERE id')) return { rows: [employee] };
    if (sql.startsWith('INSERT INTO employee_work_areas')) {
      const item = { id: 'a', employee_id: params[0], route_name: params[3], latitude: params[5], longitude: params[6],
        radius_m: params[7], route_type: params[8], path_points: JSON.parse(params[10]), route_color: params[13] };
      saved.push(item);
      return { rows: [item] };
    }
    if (sql.startsWith('SELECT w.* FROM employee_work_areas')) {
      assert.match(sql, /e.company_id = \$2 AND e.branch_id = \$3/);
      return { rows: params[1] === employee.company_id && params[2] === employee.branch_id ? saved : [] };
    }
    if (sql.startsWith('UPDATE employee_work_areas')) {
      Object.assign(saved[0], { route_name: params[0], route_type: params[5], path_points: JSON.parse(params[7]), route_color: params[11] });
      return { rows: saved };
    }
    if (sql.startsWith('SELECT * FROM employee_work_areas')) return { rows: saved };
    throw new Error('Unexpected query ' + sql.slice(0, 90));
  };
});

test('saving and editing a route preserves the color and independent streets', async () => {
  await tracker.createRoute(admin, route);
  const edited = await tracker.updateRoute(admin, 'a', { routeName: 'L2' });
  assert.equal(edited.route_color, route.routeColor);
  assert.deepEqual(edited.path_points, route.pathPoints);
  await tracker.updateRoute(admin, 'a', { routeColor: '#FF9900' });
  assert.equal(saved[0].route_color, '#ff9900');
  await tracker.updateRoute(admin, 'a', { routeType: 'circle' });
  assert.deepEqual(saved[0].path_points, []);
});

test('GPS accepts both streets but rejects the imaginary diagonal between strokes', async () => {
  await tracker.createRoute(admin, route);
  for (const lat of [18, 18.004]) {
    assert.equal((await tracker.fieldAttendanceLocation(employee, lat, 73.002)).assigned, true);
  }
  await assert.rejects(tracker.fieldAttendanceLocation(employee, 18.002, 73.002),
    err => err.location.isOutside && err.location.distanceM > 200);
});

test('existing continuous routes and circles still work', async () => {
  const result = await tracker.createRoute(admin, { employeeId: employee.id, routes: [
    { routeName: 'L1', pathPoints: [[18, 73], [18, 73.004]] },
    { routeName: 'Yard', latitude: 19, longitude: 74 }
  ] });
  assert.equal(result.count, 2);
  assert.equal((await tracker.fieldAttendanceLocation(employee, 18, 73.002)).assigned, true);
  assert.equal((await tracker.fieldAttendanceLocation(employee, 19, 74)).assigned, true);
});

test('malformed or incomplete streets and unsafe colors cannot be saved', async () => {
  for (const pathPoints of [[], route.pathPoints.slice(0, 3), [[18, 73], [18, 73]], [[91, 73], [18, 73]]]) {
    await assert.rejects(tracker.createRoute(admin, { ...route, pathPoints }), /street/i);
  }
  await assert.rejects(tracker.createRoute(admin, { ...route, routeColor: 'url(bad)' }), /color/);
  assert.equal(saved.length, 0);
});

test('another branch cannot update the route', async () => {
  await tracker.createRoute(admin, route);
  await assert.rejects(tracker.updateRoute({ ...admin, assigned_branch_id: 'elsewhere' }, 'a', { routeName: 'test' }), /not found/);
});
