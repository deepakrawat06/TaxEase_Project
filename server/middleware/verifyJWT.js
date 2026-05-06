const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { ApiError } = require('../utils/apiResponse');
const { asyncHandler } = require('../utils/helpers');

const verifyJWT = asyncHandler(async (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!token) throw new ApiError(401, 'Access token required.');

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    throw new ApiError(401, err.name === 'TokenExpiredError' ? 'Token expired.' : 'Invalid token.');
  }

  const user = await User.findById(payload.sub).select('-password -refreshTokens');
  if (!user || !user.isActive) throw new ApiError(401, 'User not found or deactivated.');

  req.user = user;
  next();
});

module.exports = verifyJWT;
