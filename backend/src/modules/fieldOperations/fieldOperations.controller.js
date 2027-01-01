const catchAsync = require('../../utils/catchAsync');
const service = require('./fieldOperations.service');

exports.uploadWorkPhoto = catchAsync(async (req, res) => {
  res.status(201).json({ success: true, data: await service.uploadWorkPhoto(req.user, req.body) });
});
exports.listMyWorkPhotos = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.listMyWorkPhotos(req.user, req.query) });
});
exports.listWorkPhotos = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.listWorkPhotos(req.user, req.query) });
});
exports.getAttendanceRegister = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.getAttendanceRegister(req.user, req.query) });
});
exports.manageAttendance = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.manageAttendance(req.user, req.body) });
});

exports.listSupervisors = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.listSupervisors(req.user) });
});
exports.listStaff = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.listStaff(req.user, req.query) });
});
exports.getNextStaffCode = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.getNextStaffCode(req.user, req.query) });
});
exports.createStaff = catchAsync(async (req, res) => {
  res.status(201).json({ success: true, data: await service.createStaff(req.user, req.body) });
});
exports.approveStaff = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.approveOrRejectEmployee(req.user, req.params.employeeId, req.body) });
});

exports.getLanguage = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.getLanguagePreference(req.user) });
});
exports.updateLanguage = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.updateLanguagePreference(req.user, req.body) });
});

exports.listZones = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.listZones(req.user) });
});
exports.createZone = catchAsync(async (req, res) => {
  res.status(201).json({ success: true, data: await service.createZone(req.user, req.body) });
});
exports.listWards = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.listWards(req.user, req.query.zoneId) });
});
exports.createWard = catchAsync(async (req, res) => {
  res.status(201).json({ success: true, data: await service.createWard(req.user, req.body) });
});
exports.listStreets = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.listStreets(req.user, req.query) });
});
exports.assignStreetMeta = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.assignStreetMeta(req.user, req.params.id, req.body) });
});

exports.listRosters = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.listRosters(req.user, req.query) });
});
exports.createRoster = catchAsync(async (req, res) => {
  res.status(201).json({ success: true, data: await service.createRoster(req.user, req.body) });
});
exports.publishRoster = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.publishRosterDate(req.user, req.body) });
});
exports.listPreviousRoutes = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.listPreviousRoutes(req.user, req.query) });
});
exports.reassignPreviousRoute = catchAsync(async (req, res) => {
  res.status(201).json({ success: true, data: await service.reassignPreviousRoute(req.user, req.body) });
});

exports.listDevices = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.listDevices(req.user) });
});
exports.getMyDevice = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.getMyDeviceStatus(req.user) });
});
exports.registerDevice = catchAsync(async (req, res) => {
  res.status(201).json({ success: true, data: await service.registerDeviceRequest(req.user, req.body) });
});
exports.approveDevice = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.approveDevice(req.user, req.params.employeeId, req.body) });
});
exports.revokeDevice = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.revokeDevice(req.user, req.params.employeeId, req.body) });
});

exports.listFaceEnrollments = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.listFaceEnrollments(req.user, req.query) });
});
exports.getMyFaceEnrollment = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.getMyFaceEnrollment(req.user) });
});
exports.submitFaceEnrollment = catchAsync(async (req, res) => {
  res.status(201).json({ success: true, data: await service.submitFaceEnrollment(req.user, req.body) });
});
exports.reviewFaceEnrollment = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.reviewFaceEnrollment(req.user, req.params.id, req.body) });
});
exports.directEnrollFace = catchAsync(async (req, res) => {
  res.status(201).json({ success: true, data: await service.directEnrollFace(req.user, req.body) });
});
exports.supervisorScanVerifyEmployee = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.supervisorScanVerifyEmployee(req.user, req.body) });
});
exports.listFaceLogs = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.listFaceLogs(req.user, req.query) });
});
exports.resetEmployeeSession = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.resetEmployeeSession(req.user, req.params.employeeId) });
});

exports.getMyTeam = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.getMyTeam(req.user, req.query) });
});
exports.supervisorScanMatch = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.supervisorScanMatch(req.user, req.body) });
});
exports.supervisorScanConfirm = catchAsync(async (req, res) => {
  res.status(201).json({ success: true, data: await service.supervisorScanConfirm(req.user, req.body) });
});
exports.getMyPendingHandoff = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.getMyPendingHandoff(req.user) });
});
exports.startTrackingFromHandoff = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.startTrackingFromHandoff(req.user, req.params.id, req.body) });
});
exports.disputeHandoff = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.disputeHandoff(req.user, req.params.id, req.body) });
});

exports.getControlRoom = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.getControlRoom(req.user, req.query) });
});
exports.acknowledgeAlert = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.acknowledgeAlert(req.user, req.params.id, req.body) });
});
exports.escalateAlert = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.escalateAlert(req.user, req.params.id, req.body) });
});
exports.closeAlert = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.closeAlert(req.user, req.params.id, req.body) });
});

exports.listTransfers = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.listTransfers(req.user) });
});
exports.createTransfer = catchAsync(async (req, res) => {
  res.status(201).json({ success: true, data: await service.createTransfer(req.user, req.body) });
});
exports.endTransfer = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.endTransfer(req.user, req.params.id) });
});

exports.getMyBreak = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.getMyActiveBreak(req.user) });
});
exports.startBreak = catchAsync(async (req, res) => {
  res.status(201).json({ success: true, data: await service.startBreak(req.user, req.body) });
});
exports.endBreak = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.endBreak(req.user) });
});

exports.listInspections = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.listInspections(req.user) });
});
exports.createInspection = catchAsync(async (req, res) => {
  res.status(201).json({ success: true, data: await service.createInspection(req.user, req.body) });
});

exports.getShiftSummary = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.getShiftSummary(req.user, req.params.employeeId, req.query.date) });
});
exports.reconcileDelayed = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.reconcileDelayedSamples(req.user, req.body) });
});

exports.listDisputes = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.listDisputes(req.user) });
});
exports.createDispute = catchAsync(async (req, res) => {
  res.status(201).json({ success: true, data: await service.createDispute(req.user, req.body) });
});
exports.addSupervisorNote = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.addSupervisorNote(req.user, req.params.id, req.body) });
});
exports.reviewDispute = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.reviewDispute(req.user, req.params.id, req.body) });
});
exports.appealDispute = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.appealDispute(req.user, req.params.id, req.body) });
});

exports.getReportSchedules = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.getReportSchedules(req.user) });
});
exports.runReportSchedule = catchAsync(async (req, res) => {
  res.status(201).json({ success: true, data: await service.runReportSchedule(req.user, req.body) });
});
exports.listReportRevisions = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.listReportRevisions(req.user, req.query) });
});

exports.getReport = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.getReport(req.user, req.query) });
});

exports.exportReport = catchAsync(async (req, res) => {
  const format = String(req.query.format || 'excel').toLowerCase();
  const { buffer, mime, filename } = await service.exportReportFile(req.user, req.query, format);
  res.setHeader('Content-Type', mime);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(buffer);
});
