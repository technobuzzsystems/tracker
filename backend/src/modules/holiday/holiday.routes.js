const express = require('express');
const router = express.Router();
const holidayController = require('./holiday.controller');
const authMiddleware = require('../../middlewares/authMiddleware');

router.use(authMiddleware.protect);
router.use(authMiddleware.restrictTo('Admin', 'HR'));

/**
 * @swagger
 * tags:
 *   name: Holiday
 *   description: Holiday management
 */

/**
 * @swagger
 * /api/v1/holidays:
 *   get:
 *     summary: Get all holidays
 *     tags: [Holiday]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Success
 */
router.get('/', holidayController.getAllHolidays);

/**
 * @swagger
 * /api/v1/holidays:
 *   post:
 *     summary: Create a holiday
 *     tags: [Holiday]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       201:
 *         description: Created
 */
router.post('/', holidayController.createHoliday);

/**
 * @swagger
 * /api/v1/holidays/{id}:
 *   patch:
 *     summary: Update a holiday
 *     tags: [Holiday]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Updated
 */
router.patch('/:id', holidayController.updateHoliday);

/**
 * @swagger
 * /api/v1/holidays/{id}:
 *   delete:
 *     summary: Delete a holiday
 *     tags: [Holiday]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Deleted
 */
router.delete('/:id', holidayController.deleteHoliday);

module.exports = router;
