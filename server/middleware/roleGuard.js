const { ApiError } = require('../utils/apiResponse');

// Usage: roleGuard('admin') or roleGuard('admin', 'ca')
const roleGuard = (...allowedRoles) => (req, res, next) => {
  if (!req.user) throw new ApiError(401, 'Authentication required.');
  if (!allowedRoles.includes(req.user.role)) {
    throw new ApiError(403, `Access restricted to: ${allowedRoles.join(', ')}`);
  }
  next();
};

module.exports = roleGuard;
