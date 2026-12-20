const catchAsync = require('../../utils/catchAsync');
const service = require('./fieldOperations.service');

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
exports.listRosters = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.listRosters(req.user, req.query) });
});
exports.createRoster = catchAsync(async (req, res) => {
  res.status(201).json({ success: true, data: await service.createRoster(req.user, req.body) });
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
exports.listDisputes = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.listDisputes(req.user) });
});
exports.createDispute = catchAsync(async (req, res) => {
  res.status(201).json({ success: true, data: await service.createDispute(req.user, req.body) });
});
exports.reviewDispute = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.reviewDispute(req.user, req.params.id, req.body) });
});
exports.getReport = catchAsync(async (req, res) => {
  res.json({ success: true, data: await service.getReport(req.user, req.query) });
});
