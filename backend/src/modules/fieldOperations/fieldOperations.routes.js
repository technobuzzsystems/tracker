const express = require('express');
const router = express.Router();
const controller = require('./fieldOperations.controller');
const authMiddleware = require('../../middlewares/authMiddleware');
const { isManagement, normalizeRole } = require('../../utils/roleUtils');
const AppError = require('../../utils/AppError');

router.use(authMiddleware.protect);

const managementOnly = (req, res, next) => {
  if (isManagement(normalizeRole(req.user?.role))) return next();
  return next(new AppError('Management access required.', 403));
};

router.get('/zones', managementOnly, controller.listZones);
router.post('/zones', managementOnly, controller.createZone);
router.get('/wards', managementOnly, controller.listWards);
router.post('/wards', managementOnly, controller.createWard);

router.get('/rosters', controller.listRosters);
router.post('/rosters', managementOnly, controller.createRoster);

router.post('/breaks/start', controller.startBreak);
router.post('/breaks/end', controller.endBreak);

router.get('/inspections', managementOnly, controller.listInspections);
router.post('/inspections', managementOnly, controller.createInspection);

router.get('/disputes', controller.listDisputes);
router.post('/disputes', controller.createDispute);
router.patch('/disputes/:id/review', managementOnly, controller.reviewDispute);

router.get('/reports', managementOnly, controller.getReport);

module.exports = router;
