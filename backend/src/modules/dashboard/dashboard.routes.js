const express = require('express');
const dashboardController = require('./dashboard.controller');
const authMiddleware = require('../../middlewares/authMiddleware');

const router = express.Router();

// All dashboard routes require a valid JWT
router.use(authMiddleware.protect);

/**
 * @swagger
 * tags:
 *   name: Dashboard
 *   description: Dashboard summary statistics
 */

/**
 * @swagger
 * /api/v1/dashboard/summary:
 *   get:
 *     summary: Get dashboard summary statistics
 *     tags: [Dashboard]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Dashboard summary retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Dashboard summary retrieved successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     totalEmployees:
 *                       type: integer
 *                       example: 124
 *                     totalDepartments:
 *                       type: integer
 *                       example: 8
 *                     presentToday:
 *                       type: integer
 *                       example: 0
 *                     employeesOnLeave:
 *                       type: integer
 *                       example: 5
 *                     pendingPayroll:
 *                       type: integer
 *                       example: 0
 *       401:
 *         description: Unauthorized – token missing or invalid
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                   example: You are not logged in! Please log in to get access.
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                   example: Something went very wrong!
 */
router.get('/summary', dashboardController.getSummary);
router.get('/activities', dashboardController.getActivities);
router.get('/charts', dashboardController.getChartsData);

module.exports = router;
