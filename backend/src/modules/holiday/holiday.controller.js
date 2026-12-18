const catchAsync = require('../../utils/catchAsync');
const holidayService = require('./holiday.service');

exports.getAllHolidays = catchAsync(async (req, res, next) => {
  const holidays = await holidayService.getAllHolidays();
  res.status(200).json({ success: true, data: holidays });
});

exports.createHoliday = catchAsync(async (req, res, next) => {
  const holiday = await holidayService.createHoliday(req.body, req.user.id);
  res.status(201).json({ success: true, data: holiday });
});

exports.updateHoliday = catchAsync(async (req, res, next) => {
  const holiday = await holidayService.updateHoliday(req.params.id, req.body, req.user.id);
  res.status(200).json({ success: true, data: holiday });
});

exports.deleteHoliday = catchAsync(async (req, res, next) => {
  await holidayService.deleteHoliday(req.params.id, req.user.id);
  res.status(200).json({ success: true, message: 'Holiday deleted successfully' });
});
