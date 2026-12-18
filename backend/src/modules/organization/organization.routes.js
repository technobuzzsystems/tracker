const express = require('express');
const organizationController = require('./organization.controller');
const authMiddleware = require('../../middlewares/authMiddleware');

const router = express.Router();

router.use(authMiddleware.protect);

/**
 * @swagger
 * /api/v1/organization/roles:
 *   get:
 *     summary: Get all roles
 *     tags: [Organization]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Roles retrieved successfully
 */
router.get('/roles', organizationController.getRoles);

/**
 * @swagger
 * /api/v1/organization/departments:
 *   get:
 *     summary: Get all departments
 *     tags: [Organization]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Departments retrieved successfully
 */
router.get('/departments', organizationController.getDepartments);

/**
 * @swagger
 * /api/v1/organization/designations:
 *   get:
 *     summary: Get all designations
 *     tags: [Organization]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Designations retrieved successfully
 */
router.get('/designations', organizationController.getDesignations);

module.exports = router;
