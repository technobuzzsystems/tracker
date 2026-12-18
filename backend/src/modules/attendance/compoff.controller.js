const compOffService = require('./compoff.service');
const AppError = require('../../utils/AppError');

exports.getAll = async (req, res, next) => {
  try {
    const result = await compOffService.getAllCompOffCredits(req.query, req.user);
    res.json({
      success: true,
      data: {
        requests: result.credits,
        pagination: result.pagination
      }
    });
  } catch (error) {
    next(error);
  }
};

exports.create = async (req, res, next) => {
  try {
    const result = await compOffService.createCompOffCredit(req.body, req.user.id);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};

exports.updateStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const result = await compOffService.updateCompOffStatus(id, req.body, req.user.id);
    res.json(result);
  } catch (error) {
    next(error);
  }
};
