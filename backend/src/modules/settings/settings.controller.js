const settingsService = require('./settings.service');
const catchAsync = require('../../utils/catchAsync');
const AppError = require('../../utils/AppError');
const { validationResult } = require('express-validator');

exports.getCompanySettings = catchAsync(async (req, res, next) => {
  const settings = await settingsService.getCompanySettings();

  if (req.user && req.user.company_id) {
    const db = require('../../config/database');
    const { rows } = await db.query('SELECT * FROM companies WHERE id = $1', [req.user.company_id]);
    if (rows.length > 0) {
      const comp = rows[0];
      if (comp.name) settings.company_name = comp.name;
      if (comp.pan_no) settings.company_pan = comp.pan_no;
      if (comp.address) settings.company_address = comp.address;
      if (comp.email || comp.contact_email) settings.company_email = comp.email || comp.contact_email;
      if (comp.phone || comp.contact_phone) settings.company_phone = comp.phone || comp.contact_phone;
      if (comp.logo_url) settings.logo_url = comp.logo_url;
    }
  }

  res.status(200).json({
    success: true,
    message: 'Company settings retrieved successfully',
    data: settings
  });
});

exports.updateCompanySettings = catchAsync(async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return next(new AppError('Invalid input data', 400));
  }

  await settingsService.updateCompanySettings(req.body);

  if (req.user && req.user.company_id) {
    const db = require('../../config/database');
    const updateFields = [];
    const updateValues = [];
    let i = 1;

    if (req.body.company_name) {
      updateFields.push(`name = $${i++}`);
      updateValues.push(req.body.company_name);
    }
    if (req.body.company_pan) {
      updateFields.push(`pan_no = $${i++}`);
      updateValues.push(req.body.company_pan);
    }
    if (req.body.company_address) {
      updateFields.push(`address = $${i++}`);
      updateValues.push(req.body.company_address);
    }
    if (req.body.company_email) {
      updateFields.push(`email = $${i++}`);
      updateFields.push(`contact_email = $${i++}`);
      updateValues.push(req.body.company_email);
      updateValues.push(req.body.company_email);
    }
    if (req.body.company_phone) {
      updateFields.push(`phone = $${i++}`);
      updateFields.push(`contact_phone = $${i++}`);
      updateValues.push(req.body.company_phone);
      updateValues.push(req.body.company_phone);
    }

    if (updateFields.length > 0) {
      updateValues.push(req.user.company_id);
      await db.query(`UPDATE companies SET ${updateFields.join(', ')} WHERE id = $${i}`, updateValues);
    }
  }

  const updatedSettings = await settingsService.getCompanySettings();

  if (req.user && req.user.company_id) {
    const db = require('../../config/database');
    const { rows } = await db.query('SELECT * FROM companies WHERE id = $1', [req.user.company_id]);
    if (rows.length > 0) {
      const comp = rows[0];
      if (comp.name) updatedSettings.company_name = comp.name;
      if (comp.pan_no) updatedSettings.company_pan = comp.pan_no;
      if (comp.address) updatedSettings.company_address = comp.address;
      if (comp.email || comp.contact_email) updatedSettings.company_email = comp.email || comp.contact_email;
      if (comp.phone || comp.contact_phone) updatedSettings.company_phone = comp.phone || comp.contact_phone;
      if (comp.logo_url) updatedSettings.logo_url = comp.logo_url;
    }
  }

  res.status(200).json({
    success: true,
    message: 'Company settings updated successfully',
    data: updatedSettings
  });
});

exports.uploadCompanyLogo = catchAsync(async (req, res, next) => {
  if (!req.file) {
    return next(new AppError('No logo file uploaded', 400));
  }

  const logoUrl = `/uploads/logos/${req.file.filename}`;
  const companyId = req.user.company_id;

  if (!companyId) {
    return next(new AppError('User is not associated with any company', 400));
  }

  const db = require('../../config/database');
  await db.query('UPDATE companies SET logo_url = $1 WHERE id = $2', [logoUrl, companyId]);

  res.status(200).json({
    success: true,
    message: 'Company logo uploaded successfully',
    logo_url: logoUrl
  });
});
