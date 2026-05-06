const authService = require('../services/auth.service');
const { ApiResponse, ApiError } = require('../utils/apiResponse');
const { asyncHandler } = require('../utils/helpers');
const auditService = require('../services/audit.service');

const REFRESH_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict',
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
};

// POST /api/auth/send-otp
const sendOTP = asyncHandler(async (req, res) => {
  const { email } = req.body;
  if (!email) throw new ApiError(400, 'Email is required.');
  await authService.sendOTP(email);
  res.json(new ApiResponse(200, null, 'OTP sent successfully.'));
});

// POST /api/auth/verify-otp
const verifyOTP = asyncHandler(async (req, res) => {
  const { email, otp } = req.body;
  if (!email || !otp) throw new ApiError(400, 'Email and OTP are required.');

  const user = await authService.verifyOTP(email, otp);
  const { accessToken, refreshToken } = authService.generateTokens(user._id, user.role);
  await authService.saveRefreshToken(user._id, refreshToken);

  res.cookie('refreshToken', refreshToken, REFRESH_COOKIE_OPTIONS);
  res.json(
    new ApiResponse(200, { accessToken, user: user.toSafeObject() }, 'Login successful.')
  );
});

// POST /api/auth/google
const googleLogin = asyncHandler(async (req, res) => {
  const { idToken } = req.body;
  if (!idToken) throw new ApiError(400, 'Google ID token required.');

  const user = await authService.verifyGoogleToken(idToken);
  const { accessToken, refreshToken } = authService.generateTokens(user._id, user.role);
  await authService.saveRefreshToken(user._id, refreshToken);

  res.cookie('refreshToken', refreshToken, REFRESH_COOKIE_OPTIONS);
  res.json(
    new ApiResponse(200, { accessToken, user: user.toSafeObject() }, 'Google login successful.')
  );
});

// POST /api/auth/refresh
const refreshToken = asyncHandler(async (req, res) => {
  const token = req.cookies?.refreshToken || req.body?.refreshToken;
  if (!token) throw new ApiError(401, 'Refresh token required.');

  const { accessToken, refreshToken: newRefresh, user } = await authService.rotateRefreshToken(token);

  res.cookie('refreshToken', newRefresh, REFRESH_COOKIE_OPTIONS);
  res.json(new ApiResponse(200, { accessToken, user: user.toSafeObject() }, 'Token refreshed.'));
});

// POST /api/auth/logout
const logout = asyncHandler(async (req, res) => {
  const token = req.cookies?.refreshToken || req.body?.refreshToken;
  if (token && req.user) {
    await authService.revokeRefreshToken(req.user._id, token);
  }
  res.clearCookie('refreshToken');

  await auditService.log({
    actor: req.user,
    action: 'LOGOUT',
    ip: req.ip,
  });

  res.json(new ApiResponse(200, null, 'Logged out successfully.'));
});

module.exports = { sendOTP, verifyOTP, googleLogin, refreshToken, logout };
