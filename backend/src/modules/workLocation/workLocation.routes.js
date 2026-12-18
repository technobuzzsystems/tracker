const express = require('express');
const router = express.Router();
const controller = require('./workLocation.controller');
const authMiddleware = require('../../middlewares/authMiddleware');

router.use(authMiddleware.protect);

// Accessible by all authenticated users (Employees, Branch Admin, Company Admin, Super Admin)
router.get('/my', controller.getMyLogs);
router.post('/upload', controller.uploadPhoto);
router.delete('/:id', controller.deleteLog);

// All logs view (Filtered by role in service: Super Admin sees all, Company/Branch Admin sees their scope, Employee sees own)
router.get('/all', controller.getAllLogs);

module.exports = router;
