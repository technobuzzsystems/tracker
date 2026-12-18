const express = require('express');
const { body } = require('express-validator');
const settingsController = require('./settings.controller');
const settingsUpload = require('./settings.upload');
const authMiddleware = require('../../middlewares/authMiddleware');

const router = express.Router();

/**
 * @swagger
 * /api/v1/settings/company:
 *   get:
 *     summary: Get company settings
 *     tags: [Settings]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Settings retrieved successfully
 *       401:
 *         description: Unauthorized
 */
router.get(
  '/company',
  authMiddleware.protect,
  settingsController.getCompanySettings
);

/**
 * @swagger
 * /api/v1/settings/company:
 *   put:
 *     summary: Update company settings
 *     tags: [Settings]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             additionalProperties: true
 *     responses:
 *       200:
 *         description: Settings updated successfully
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden (Admin only)
 */
router.put(
  '/company',
  authMiddleware.protect,
  authMiddleware.restrictTo('Admin'),
  settingsController.updateCompanySettings
);

/**
 * @swagger
 * /api/v1/settings/company/logo:
 *   post:
 *     summary: Upload company logo
 *     tags: [Settings]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               logo:
 *                 type: string
 *                 format: binary
 *     responses:
 *       200:
 *         description: Logo uploaded successfully
 *       400:
 *         description: Invalid file
 *       401:
 *         description: Unauthorized
 */
router.post(
  '/company/logo',
  authMiddleware.protect,
  authMiddleware.restrictTo('Admin', 'Super_Admin', 'Company_Admin', 'Branch_Admin'),
  settingsUpload.uploadLogo,
  settingsController.uploadCompanyLogo
);

module.exports = router;
