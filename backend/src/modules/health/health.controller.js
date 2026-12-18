const catchAsync = require('../../utils/catchAsync');
const db = require('../../config/database');

exports.checkHealth = catchAsync(async (req, res, next) => {
  // Test Database Connection
  const result = await db.query('SELECT NOW()');
  
  res.status(200).json({
    status: 'success',
    message: 'Server is healthy and running',
    timestamp: result.rows[0].now,
  });
});
