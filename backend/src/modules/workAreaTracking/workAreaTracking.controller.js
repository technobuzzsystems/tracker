const catchAsync = require('../../utils/catchAsync');
const service = require('./workAreaTracking.service');

// ─── ESS (Employee) Endpoints ───────────────────────────────────────────────

exports.getMyStatus = catchAsync(async (req, res) => {
  const data = await service.getMyTrackingStatus(req.user);
  res.status(200).json({ success: true, data });
});

exports.startTracking = catchAsync(async (req, res) => {
  const io = req.app.get('io');
  const data = await service.startTracking(req.user, req.body, io);
  res.status(200).json({
    success: true,
    message: data.deviceChanged
      ? 'Work Area Tracking started (⚠️ New device detected — Admin notified).'
      : 'Work Area Tracking started successfully!',
    data
  });
});

exports.recordPing = catchAsync(async (req, res) => {
  const io = req.app.get('io');
  const data = await service.recordPing(req.user, req.body, io);
  res.status(200).json({ success: true, data });
});

exports.batchSyncPings = catchAsync(async (req, res) => {
  const io = req.app.get('io');
  const data = await service.batchSyncPings(req.user, req.body, io);
  res.status(200).json({ success: true, data });
});

exports.submitReason = catchAsync(async (req, res) => {
  const io = req.app.get('io');
  const data = await service.submitReason(req.user, req.body, io);
  res.status(200).json({
    success: true,
    message: 'Reason submitted and Admin notified successfully.',
    data
  });
});

exports.stopTracking = catchAsync(async (req, res) => {
  const io = req.app.get('io');
  const data = await service.stopTracking(req.user, req.body, io);
  res.status(200).json({
    success: true,
    message: 'Work Area Tracking stopped.',
    data
  });
});

// ─── Admin Route Assignment (Multiple Routes per Employee) ──────────────────

exports.routeCatalog = catchAsync(async (req, res) => {
  const data = await service.routeCatalog.list(req.user);
  res.json({ success: true, data });
});

exports.saveDefinition = catchAsync(async (req, res) => {
  const data = await service.routeCatalog.save(req.user, req.params.id, req.body);
  res.status(req.params.id ? 200 : 201).json({ success: true, data });
});

exports.importDefinitions = catchAsync(async (req, res) => {
  const data = await service.routeCatalog.importDefinitions(req.user, req.body);
  res.status(201).json({ success: true, data });
});

exports.assignDefinitions = catchAsync(async (req, res) => {
  const data = await service.routeCatalog.assign(req.user, req.body);
  res.json({ success: true, data });
});

exports.removeAssignment = catchAsync(async (req, res) => {
  const data = await service.routeCatalog.unassign(req.user, req.params.id, req.params.assignmentId);
  res.json({ success: true, data });
});

exports.deleteDefinition = catchAsync(async (req, res) => {
  await service.routeCatalog.remove(req.user, req.params.id, req.body?.password);
  res.json({ success: true });
});

exports.listRoutes = catchAsync(async (req, res) => {
  const routes = await service.listRoutes(req.user, req.query);
  res.status(200).json({ success: true, data: { routes } });
});

exports.createRoute = catchAsync(async (req, res) => {
  const result = await service.createRoute(req.user, req.body);
  const count = result?.count || 1;
  res.status(201).json({
    success: true,
    message: count > 1
      ? `${count} Work Areas / Routes assigned successfully!`
      : 'Work Area / Route assigned successfully!',
    data: result
  });
});

exports.updateRoute = catchAsync(async (req, res) => {
  const route = await service.updateRoute(req.user, req.params.id, req.body);
  res.status(200).json({
    success: true,
    message: 'Work Area / Route updated successfully!',
    data: route
  });
});

exports.deleteRoute = catchAsync(async (req, res) => {
  const data = await service.routeCatalog.removeLegacy(req.user, req.params.id, req.body?.password);
  res.status(200).json({
    success: true,
    message: 'Work Area / Route removed.',
    data
  });
});

// ─── Admin Live Monitor, Report, Trail & Device Alerts ──────────────────────

exports.getLiveMonitor = catchAsync(async (req, res) => {
  const data = await service.getLiveMonitor(req.user);
  res.status(200).json({ success: true, data });
});

exports.getHistoryTrail = catchAsync(async (req, res) => {
  const data = await service.getHistoryTrail(req.user, req.query);
  res.status(200).json({ success: true, data });
});

exports.getReport = catchAsync(async (req, res) => {
  const data = await service.getReport(req.user, req.query);
  res.status(200).json({ success: true, data });
});

exports.getExitTrail = catchAsync(async (req, res) => {
  const data = await service.getExitTrail(req.user, req.params.id);
  res.status(200).json({ success: true, data });
});

exports.reviewExit = catchAsync(async (req, res) => {
  const data = await service.reviewExit(req.user, req.params.id, req.body);
  res.status(200).json({
    success: true,
    message: `Incident marked as ${data.admin_status}.`,
    data
  });
});

exports.listDeviceAlerts = catchAsync(async (req, res) => {
  const alerts = await service.listDeviceAlerts(req.user);
  res.status(200).json({ success: true, data: { alerts } });
});

exports.resolveDeviceAlert = catchAsync(async (req, res) => {
  const data = await service.resolveDeviceAlert(req.user, req.params.id, req.body);
  res.status(200).json({
    success: true,
    message: data.status === 'approved_new_device'
      ? 'New device approved and bound as employee primary device.'
      : 'Device change alert flagged.',
    data
  });
});

exports.resetEmployeeDevice = catchAsync(async (req, res) => {
  const data = await service.resetEmployeeDevice(req.user, req.params.employeeId);
  res.status(200).json({
    success: true,
    message: 'Registered device reset. Next device used by employee will be bound.',
    data
  });
});

// ─── Tracker Portal: Dashboard, Employees, Rides & Reports ──────────────────

exports.getDashboard = catchAsync(async (req, res) => {
  const data = await service.getDashboardSummary(req.user, req.query);
  res.status(200).json({ success: true, data });
});

exports.listTrackingEmployees = catchAsync(async (req, res) => {
  const employees = await service.listTrackingEmployees(req.user);
  res.status(200).json({ success: true, data: { employees } });
});

exports.listRideSchedules = catchAsync(async (req, res) => {
  const schedules = await service.listRideSchedules(req.user, req.query);
  res.status(200).json({ success: true, data: { schedules } });
});

exports.createRideSchedule = catchAsync(async (req, res) => {
  const result = await service.createRideSchedule(req.user, req.body);
  res.status(201).json({
    success: true,
    message: result.count > 1
      ? `Ride schedule assigned for ${result.count} days!`
      : 'Ride schedule assigned successfully!',
    data: result
  });
});

exports.updateRideSchedule = catchAsync(async (req, res) => {
  const data = await service.updateRideSchedule(req.user, req.params.id, req.body);
  res.status(200).json({
    success: true,
    message: 'Ride schedule updated successfully!',
    data
  });
});

exports.deleteRideSchedule = catchAsync(async (req, res) => {
  const data = await service.deleteRideSchedule(req.user, req.params.id);
  res.status(200).json({
    success: true,
    message: 'Ride schedule deleted.',
    data
  });
});

exports.startRide = catchAsync(async (req, res) => {
  const io = req.app.get('io');
  const data = await service.startRide(req.user, req.body, io);
  res.status(200).json({
    success: true,
    message: data.message,
    data
  });
});

exports.completeRide = catchAsync(async (req, res) => {
  const io = req.app.get('io');
  const data = await service.completeRide(req.user, req.body, io);
  res.status(200).json({
    success: true,
    message: data.message,
    data
  });
});

exports.getRidesReport = catchAsync(async (req, res) => {
  const data = await service.getRidesReport(req.user, req.query);
  res.status(200).json({ success: true, data });
});

// ─── Tracker Admin Login Accounts ───────────────────────────────────────────

exports.listCompanyBranches = catchAsync(async (req, res) => {
  const branches = await service.listCompanyBranches(req.user, req.query);
  res.status(200).json({ success: true, data: { branches } });
});

exports.listTrackerAdmins = catchAsync(async (req, res) => {
  const accounts = await service.listTrackerAdmins(req.user, req.query);
  res.status(200).json({ success: true, data: { accounts } });
});

exports.createTrackerAdmin = catchAsync(async (req, res) => {
  const account = await service.createTrackerAdmin(req.user, req.body);
  res.status(201).json({
    success: true,
    message: `Tracker Admin account (${account.email}) created successfully!`,
    data: account
  });
});

exports.toggleTrackerAdminStatus = catchAsync(async (req, res) => {
  const account = await service.toggleTrackerAdminStatus(req.user, req.params.id, req.body.isActive);
  res.status(200).json({
    success: true,
    message: account.is_active ? 'Tracker Admin account activated.' : 'Tracker Admin account deactivated.',
    data: account
  });
});

exports.resetTrackerAdminPassword = catchAsync(async (req, res) => {
  const data = await service.resetTrackerAdminPassword(req.user, req.params.id, req.body.newPassword);
  res.status(200).json({
    success: true,
    message: 'Tracker Admin password updated successfully!',
    data
  });
});

// ─── Dedicated Field Employee Login & Punch-In Auto-Tracking ────────────────

exports.fieldEmployeeLogin = catchAsync(async (req, res) => {
  const { username, email, password, deviceId, deviceName } = req.body;
  const data = await service.fieldEmployeeLogin(username || email, password, { deviceId, deviceName });
  res.status(200).json({
    success: true,
    message: 'Field Employee login successful!',
    data
  });
});

exports.requestFieldLoginOtp = catchAsync(async (req, res) => {
  const { identifier, username, phone, email } = req.body;
  const data = await service.requestFieldLoginOtp(identifier || username || phone || email);
  res.status(200).json({
    success: true,
    message: data.message,
    data
  });
});

exports.verifyFieldLoginOtp = catchAsync(async (req, res) => {
  const { identifier, username, phone, email, otp, deviceId, deviceName } = req.body;
  const data = await service.verifyFieldLoginOtp(identifier || username || phone || email, otp, { deviceId, deviceName });
  res.status(200).json({
    success: true,
    message: 'OTP verified! Field Employee login successful.',
    data
  });
});

exports.verifyFirebaseFieldLogin = catchAsync(async (req, res) => {
  const { idToken, deviceId, deviceName } = req.body;
  const data = await service.verifyFirebaseFieldLogin(idToken, { deviceId, deviceName });
  res.status(200).json({
    success: true,
    message: 'Phone OTP verified! Field Employee login successful.',
    data
  });
});

exports.punchInAndStartTracking = catchAsync(async (req, res) => {
  const io = req.app.get('io');
  const data = await service.punchInAndStartTracking(req.user, req.body, io);
  if (data?.blocked) {
    return res.status(200).json({
      success: false,
      blocked: true,
      warningCode: data.warningCode || 'OUTSIDE_ROUTE',
      message: data.warningMessage || 'Please go to your assigned work location to punch in.',
      data
    });
  }
  res.status(200).json({
    success: true,
    message: data.trackingStarted
      ? 'Punched In & Live Tracking Started!'
      : (data.trackingNote || 'Punched In successfully!'),
    data
  });
});

exports.stopTrackingAndPunchOut = catchAsync(async (req, res) => {
  const io = req.app.get('io');
  const data = await service.stopTrackingAndPunchOut(req.user, req.body, io);
  res.status(200).json({
    success: true,
    message: data.justPunchedOut
      ? 'Tracking Stopped & Punched Out successfully!'
      : 'Tracking stopped successfully!',
    data
  });
});

// ─── Route Shortcuts / Alternate Paths ──────────────────────────────────────

exports.submitShortcut = catchAsync(async (req, res) => {
  const io = req.app.get('io');
  const shortcut = await service.submitShortcut(req.user, req.body, io);
  res.status(201).json({
    success: true,
    message: 'Route shortcut reported to Tracker Admin!',
    data: shortcut
  });
});

exports.listMyShortcuts = catchAsync(async (req, res) => {
  const shortcuts = await service.listMyShortcuts(req.user);
  res.status(200).json({ success: true, data: { shortcuts } });
});

exports.listShortcuts = catchAsync(async (req, res) => {
  const shortcuts = await service.listShortcuts(req.user, req.query);
  res.status(200).json({ success: true, data: { shortcuts } });
});

exports.reviewShortcut = catchAsync(async (req, res) => {
  const shortcut = await service.reviewShortcut(req.user, req.params.id, req.body);
  res.status(200).json({
    success: true,
    message: `Shortcut marked as ${shortcut.admin_status}.`,
    data: shortcut
  });
});

// ─── Employee Field Credentials & Punch In/Out Status ───────────────────────

exports.listEmployeeFieldLogins = catchAsync(async (req, res) => {
  const employees = await service.listEmployeeFieldLogins(req.user, req.query);
  res.status(200).json({ success: true, data: { employees } });
});

exports.upsertEmployeeFieldLogin = catchAsync(async (req, res) => {
  const cred = await service.upsertEmployeeFieldLogin(req.user, req.params.employeeId, req.body);
  res.status(200).json({
    success: true,
    message: `Field tracking login (${cred.username}) saved successfully!`,
    data: cred
  });
});

exports.toggleEmployeeFieldLoginStatus = catchAsync(async (req, res) => {
  const cred = await service.toggleEmployeeFieldLoginStatus(req.user, req.params.employeeId, req.body.isActive);
  res.status(200).json({
    success: true,
    message: cred.is_active ? 'Employee field login enabled.' : 'Employee field login disabled.',
    data: cred
  });
});

// ─── Delegated Tracker Admin Access (Branch Admin / Company Admin / Employee)

exports.listAccessCandidates = catchAsync(async (req, res) => {
  const candidates = await service.listAccessCandidates(req.user);
  res.status(200).json({ success: true, data: { candidates } });
});

exports.grantTrackerAccess = catchAsync(async (req, res) => {
  const grant = await service.grantTrackerAccess(req.user, req.body);
  res.status(200).json({
    success: true,
    message: 'Tracker Admin access granted successfully!',
    data: grant
  });
});

exports.revokeTrackerAccess = catchAsync(async (req, res) => {
  const data = await service.revokeTrackerAccess(req.user, req.params.userId);
  res.status(200).json({
    success: true,
    message: 'Tracker Admin access revoked.',
    data
  });
});


exports.uploadWorkPhoto = catchAsync(async (req, res) => {
  const data = await service.uploadWorkPhoto(req.user, req.body);
  res.status(200).json({ success: true, data });
});


exports.fieldEmployeeLogout = catchAsync(async (req, res) => {
  const data = await service.fieldEmployeeLogout(req.user);
  res.status(200).json({ success: true, data });
});

exports.recordClientFaceLog = catchAsync(async (req, res) => {
  const data = await service.recordClientFaceLog(req.user, req.body);
  res.status(201).json({ success: true, data });
});

exports.assignCurrentPathAsRoute = catchAsync(async (req, res) => {
  const io = req.app.get('io');
  const data = await service.assignCurrentPathAsRoute(req.user, req.params.sessionId, req.body || {}, io);
  res.status(200).json({
    success: true,
    message: `Current path assigned as "${data.route.route_name}". Waiting for the next GPS reading.`,
    data
  });
});

exports.getEmployeeOverview = catchAsync(async (req, res) => {
  const data = await service.getEmployeeOverview(req.user, req.params.employeeId);
  res.status(200).json({ success: true, data });
});

exports.assignEmployeeSupervisor = catchAsync(async (req, res) => {
  const data = await service.assignEmployeeSupervisor(req.user, req.params.employeeId, req.body?.supervisorId || null);
  res.status(200).json({
    success: true,
    message: `Supervisor updated to ${data.supervisorName}.`,
    data
  });
});

exports.getMonthlyAttendanceRouteReport = catchAsync(async (req, res) => {
  const format = String(req.query?.format || 'json').toLowerCase();
  const report = await service.getMonthlyAttendanceRouteReport(req.user, req.query || {});
  if (format === 'xlsx') {
    const buf = service.buildMonthlyAttendanceXlsxBuffer(report);
    const fname = `attendance-route-hours-${report.month}.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${fname}"`);
    return res.status(200).send(buf);
  }
  if (format === 'csv') {
    const csv = service.buildMonthlyAttendanceCsv(report);
    const fname = `attendance-route-hours-${report.month}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${fname}"`);
    return res.status(200).send('\uFEFF' + csv);
  }
  res.status(200).json({ success: true, data: report });
});
