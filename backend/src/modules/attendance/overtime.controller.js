const overtimeService = require('./overtime.service');
const AppError = require('../../utils/AppError');

exports.getAll = async (req, res, next) => {
  try {
    const result = await overtimeService.getAllOvertimeRequests(req.query, req.user);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

exports.create = async (req, res, next) => {
  try {
    const result = await overtimeService.createOvertimeRequest(req.body, req.user.id);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};

exports.updateStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const result = await overtimeService.updateOvertimeStatus(id, req.body, req.user.id);
    res.json(result);
  } catch (error) {
    next(error);
  }
};
