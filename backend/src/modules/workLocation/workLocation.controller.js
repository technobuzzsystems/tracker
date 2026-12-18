const catchAsync = require('../../utils/catchAsync');
const workLocationService = require('./workLocation.service');

exports.getMyLogs = catchAsync(async (req, res) => {
  const logs = await workLocationService.getMyWorkLocations(req.user, req.query);
  res.status(200).json({
    success: true,
    data: { logs }
  });
});

exports.getAllLogs = catchAsync(async (req, res) => {
  const logs = await workLocationService.getAllWorkLocations(req.user, req.query);
  res.status(200).json({
    success: true,
    data: { logs }
  });
});

exports.uploadPhoto = catchAsync(async (req, res) => {
  const log = await workLocationService.uploadWorkLocationPhoto(req.user, req.body);
  const stage = String(req.body.stage || 'BEFORE').toUpperCase();
  res.status(200).json({
    success: true,
    message: stage === 'BEFORE'
      ? 'Before Work photo with GPS location & Indian Time uploaded successfully!'
      : 'After Work photo with GPS location & Indian Time uploaded successfully!',
    data: { log }
  });
});

exports.deleteLog = catchAsync(async (req, res) => {
  const data = await workLocationService.deleteWorkLocation(req.user, req.params.id);
  res.status(200).json({
    success: true,
    message: 'Work location log deleted.',
    data
  });
});
