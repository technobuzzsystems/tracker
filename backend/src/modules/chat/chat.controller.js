const { validationResult } = require('express-validator');
const catchAsync = require('../../utils/catchAsync');
const chatService = require('./chat.service');
const AppError = require('../../utils/AppError');

/**
 * Chat Controller — Thin HTTP interface for AI Chat endpoints.
 */

exports.sendMessage = catchAsync(async (req, res, next) => {
  // 1. Check Validation Errors from express-validator
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array().map(err => ({ field: err.path || err.param, message: err.msg }))
    });
  }

  const { message, conversationId } = req.body;

  // 2. Delegate to ChatService
  const result = await chatService.handleChatMessage({
    message,
    conversationId: conversationId || null,
    user: req.user
  });

  // 3. Send HTTP Response
  res.status(200).json({
    success: true,
    data: result
  });
});
