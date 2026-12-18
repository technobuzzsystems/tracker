const express = require('express');
const { body } = require('express-validator');
const chatController = require('./chat.controller');
const authMiddleware = require('../../middlewares/authMiddleware');

const router = express.Router();

// Require authentication for all chat endpoints
router.use(authMiddleware.protect);

/**
 * Validation rules for chat message payload
 */
const validateChatMessage = [
  body('message')
    .exists({ checkNull: true, checkFalsy: true }).withMessage('Message is required')
    .isString().withMessage('Message must be a string')
    .trim()
    .isLength({ min: 1, max: 1000 }).withMessage('Message cannot exceed 1000 characters'),
  body('conversationId')
    .optional({ nullable: true, checkFalsy: true })
    .isUUID().withMessage('conversationId must be a valid UUID')
];

/**
 * POST /api/v1/chat/message
 * Send a message to the AI Payroll Assistant
 */
router.post('/message', validateChatMessage, chatController.sendMessage);

module.exports = router;
