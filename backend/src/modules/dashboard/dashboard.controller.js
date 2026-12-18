const dashboardService = require('./dashboard.service');
const catchAsync = require('../../utils/catchAsync');

/**
 * GET /api/v1/dashboard/summary
 * Returns the core dashboard statistics and alerts for the authenticated user.
 */
exports.getSummary = catchAsync(async (req, res, next) => {
  const companyId = req.user?.role === 'SUPER_ADMIN' ? null : (req.user?.company_id || null);
  const data = await dashboardService.getSummary(companyId);

  res.status(200).json({
    success: true,
    message: 'Dashboard summary retrieved successfully',
    data,
  });
});

/**
 * GET /api/v1/dashboard/activities
 * Returns recent system activities.
 */
exports.getActivities = catchAsync(async (req, res, next) => {
  const data = await dashboardService.getActivities();

  res.status(200).json({
    success: true,
    message: 'Dashboard activities retrieved successfully',
    data,
  });
});

/**
 * GET /api/v1/dashboard/charts
 * Returns data for dashboard charts.
 */
exports.getChartsData = catchAsync(async (req, res, next) => {
  const data = await dashboardService.getChartsData();

  res.status(200).json({
    success: true,
    message: 'Dashboard charts retrieved successfully',
    data,
  });
});
