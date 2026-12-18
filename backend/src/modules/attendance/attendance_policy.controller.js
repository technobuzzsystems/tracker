const catchAsync = require('../../utils/catchAsync');
const attendancePolicyService = require('./attendance_policy.service');

exports.getPolicy = catchAsync(async (req, res, next) => {
  const policy = await attendancePolicyService.getCurrentPolicy(req.user.company_id);
  
  res.status(200).json({
    success: true,
    data: policy
  });
});

exports.updatePolicy = catchAsync(async (req, res, next) => {
  const updatedPolicy = await attendancePolicyService.updatePolicy(
    req.body,
    req.user.id,
    req.user.company_id
  );
  
  res.status(200).json({
    success: true,
    message: 'Attendance policy updated successfully',
    data: updatedPolicy
  });
});
