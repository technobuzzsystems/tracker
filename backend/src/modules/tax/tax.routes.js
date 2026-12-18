// tax.routes.js
const express = require('express');
const router = express.Router();
const taxController = require('./tax.controller');
const auth = require('../../middlewares/authMiddleware');

const adminRoles = ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'ADMIN', 'HR'];

// Protect all tax routes
router.use(auth.protect);

// GET /api/tax/declarations
router.get('/declarations', taxController.getTaxProfileAndDeclarations);

// GET /api/tax/declarations/all
router.get('/declarations/all', auth.restrictTo(...adminRoles), taxController.getAllTaxDeclarations);

// POST /api/tax/declarations
router.post('/declarations', taxController.saveTaxDeclarations);

// PATCH /api/tax/declarations/:id/status
router.patch('/declarations/:id/status', auth.restrictTo(...adminRoles), taxController.updateTaxDeclarationStatus);

// PATCH /api/tax/declarations/:id/sections
router.patch('/declarations/:id/sections', auth.restrictTo(...adminRoles), taxController.updateDeclarationSections);

// GET /api/tax/24q/export
router.get('/24q/export', auth.restrictTo(...adminRoles), taxController.export24QData);

// GET /api/tax/monthly-tds/export
router.get('/monthly-tds/export', auth.restrictTo(...adminRoles), taxController.exportMonthlyTDSData);

// GET /api/tax/form16/summary
router.get('/form16/summary', taxController.downloadTaxSummary);

// GET /api/tax/form16/official
router.get('/form16/official', taxController.downloadOfficialForm16);

module.exports = router;
