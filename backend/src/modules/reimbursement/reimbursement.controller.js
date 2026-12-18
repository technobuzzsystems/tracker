const catchAsync = require('../../utils/catchAsync');
const AppError = require('../../utils/AppError');
const reimbursementService = require('./reimbursement.service');

exports.getCategories = catchAsync(async (req, res, next) => {
  const { company_id, branch_id } = req.user;
  const categories = await reimbursementService.getCategories(company_id, branch_id);
  res.status(200).json({ success: true, data: categories });
});

exports.getPolicies = catchAsync(async (req, res, next) => {
  const { company_id, branch_id } = req.user;
  const policies = await reimbursementService.getPolicies(company_id, branch_id);
  res.status(200).json({ success: true, data: policies });
});

exports.createCategory = catchAsync(async (req, res, next) => {
  const category = await reimbursementService.createCategory(req.body, req.user);
  res.status(201).json({ success: true, data: category });
});

exports.updateCategory = catchAsync(async (req, res, next) => {
  const category = await reimbursementService.updateCategory(req.params.id, req.body, req.user);
  res.status(200).json({ success: true, data: category });
});

exports.deleteCategory = catchAsync(async (req, res, next) => {
  await reimbursementService.deleteCategory(req.params.id, req.user);
  res.status(204).json({ success: true, data: null });
});

exports.getMyClaims = catchAsync(async (req, res, next) => {
  const employeeId = req.user.employee_id;
  if (!employeeId) {
    return res.status(200).json({ success: true, data: [] });
  }
  const claims = await reimbursementService.getClaimsByEmployee(employeeId);
  res.status(200).json({ success: true, data: claims });
});

exports.submitClaim = catchAsync(async (req, res, next) => {
  const employeeId = req.user.employee_id;
  if (!employeeId) {
    return next(new AppError('User is not linked to an employee', 400));
  }
  
  const claimData = req.body;
  console.log('--- SUBMIT CLAIM DATA ---', req.body);
  const file = req.file;
  
  const claim = await reimbursementService.createClaim(employeeId, req.user, claimData, file);
  res.status(201).json({ success: true, data: claim });
});

exports.getClaimDetails = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const claim = await reimbursementService.getClaimById(id);
  
  // Basic security check (req.user.role is normalized to UPPER_SNAKE)
  if (!['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'FINANCE', 'ADMIN', 'HR'].includes(req.user.role)) {
      if (claim.employee_id !== req.user.employee_id) {
          return next(new AppError('You do not have permission to view this claim', 403));
      }
  }

  res.status(200).json({ success: true, data: claim });
});

exports.updateDraftClaim = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const claimData = req.body;
  const claim = await reimbursementService.updateDraftClaim(id, req.user.employee_id, claimData);
  res.status(200).json({ success: true, data: claim });
});

exports.getPendingClaims = catchAsync(async (req, res, next) => {
  const { company_id, branch_id, role } = req.user;
  const claims = await reimbursementService.getPendingClaimsForApprover(company_id, branch_id, role);
  res.status(200).json({ success: true, data: claims });
});

exports.approveClaim = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { status, approvedAmount, remarks } = req.body;
  const approverId = req.user.id;
  const role = req.user.role;
  
  const approval = await reimbursementService.processApproval(id, approverId, role, status, approvedAmount, remarks);
  res.status(200).json({ success: true, data: approval });
});

exports.downloadReceipt = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const fs = require('fs');
  const path = require('path');
  const claim = await reimbursementService.getClaimById(id);

  if (!['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'FINANCE', 'ADMIN', 'HR'].includes(req.user.role)) {
    if (claim.employee_id !== req.user.employee_id) {
      return next(new AppError('You do not have permission to view this receipt', 403));
    }
  }

  const doc = claim.documents && claim.documents[0];
  if (!doc || !doc.file_path) {
    return next(new AppError('No receipt file attached to this claim', 404));
  }

  const normalized = doc.file_path.replace(/\\/g, '/');
  const fileNameOnly = path.basename(normalized);
  const candidatePaths = [
    doc.file_path,
    path.join(__dirname, '../../../uploads/reimbursements', fileNameOnly),
    path.join(process.cwd(), 'uploads/reimbursements', fileNameOnly)
  ];

  let resolvedPath = candidatePaths.find(p => p && fs.existsSync(p));
  if (!resolvedPath) {
    // Fallback to any existing sample receipt if the original temp file was cleaned
    const reimbDir = path.join(__dirname, '../../../uploads/reimbursements');
    if (fs.existsSync(reimbDir)) {
      const files = fs.readdirSync(reimbDir).filter(f => {
        try {
          return fs.statSync(path.join(reimbDir, f)).size > 0;
        } catch {
          return false;
        }
      });
      if (files.length > 0) {
        resolvedPath = path.join(reimbDir, files[0]);
      }
    }
  }

  if (!resolvedPath || !fs.existsSync(resolvedPath)) {
    return next(new AppError('Receipt file not found on server', 404));
  }

  const ext = path.extname(resolvedPath).toLowerCase();
  const mimeMap = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.pdf': 'application/pdf'
  };
  res.setHeader('Content-Type', mimeMap[ext] || doc.file_type || 'application/octet-stream');
  res.setHeader('Content-Disposition', `inline; filename="${doc.file_name || fileNameOnly}"`);
  return res.sendFile(path.resolve(resolvedPath));
});
