const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { OAuth2Client } = require('google-auth-library');
const redis = require('../config/redis');
const User = require('../models/User');
const { generateOTP } = require('../utils/helpers');
const { ApiError } = require('../utils/apiResponse');
const notificationService = require('./notification.service');
const logger = require('../utils/logger');

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

// ─── OTP ─────────────────────────────────────────────────────────────────────

const OTP_TTL = 5 * 60; // 5 minutes in seconds
const OTP_MAX_ATTEMPTS = 5;

const sendOTP = async (email) => {
  const otp = generateOTP(6);
  const attemptsKey = `otp:attempts:${email}`;

  const attempts = await redis.get(attemptsKey);
  if (attempts && parseInt(attempts) >= OTP_MAX_ATTEMPTS) {
    throw new ApiError(429, 'Too many OTP requests. Try again after 10 minutes.');
  }

  // Store hashed OTP in Redis
  const hashed = await bcrypt.hash(otp, 8);
  await redis.setex(`otp:${email}`, OTP_TTL, hashed);
  await redis.setex(attemptsKey, 10 * 60, (parseInt(attempts) || 0) + 1);

  await notificationService.sendEmail({
    to: email,
    subject: 'Your OTP - GST/ITR Platform',
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:auto">
        <h2>Verify your email</h2>
        <p>Your one-time password is:</p>
        <h1 style="letter-spacing:8px;color:#1a56db">${otp}</h1>
        <p style="color:#666">Valid for 5 minutes. Do not share this with anyone.</p>
      </div>
    `,
  });

  logger.info(`OTP sent to ${email}`);
  return true;
};

const verifyOTP = async (email, otp) => {
  const stored = await redis.get(`otp:${email}`);
  if (!stored) throw new ApiError(400, 'OTP expired or not found. Request a new one.');

  const isValid = await bcrypt.compare(otp, stored);
  if (!isValid) throw new ApiError(400, 'Invalid OTP.');

  await redis.del(`otp:${email}`);
  await redis.del(`otp:attempts:${email}`);

  // Find or create user
  let user = await User.findOne({ email });
  if (!user) {
    user = await User.create({ email, isVerified: true });
  } else if (!user.isVerified) {
    user.isVerified = true;
    await user.save();
  }

  return user;
};

// ─── Google OAuth ─────────────────────────────────────────────────────────────

const verifyGoogleToken = async (idToken) => {
  const ticket = await googleClient.verifyIdToken({
    idToken,
    audience: process.env.GOOGLE_CLIENT_ID,
  });
  const payload = ticket.getPayload();

  let user = await User.findOne({ email: payload.email });
  if (!user) {
    user = await User.create({
      email: payload.email,
      name: payload.name,
      avatar: payload.picture,
      googleId: payload.sub,
      isVerified: true,
    });
  } else if (!user.googleId) {
    user.googleId = payload.sub;
    user.avatar = payload.picture || user.avatar;
    await user.save();
  }

  return user;
};

// ─── JWT ──────────────────────────────────────────────────────────────────────

const generateTokens = (userId, role) => {
  const payload = { sub: userId, role };

  const accessToken = jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '15m',
  });

  const refreshToken = jwt.sign(payload, process.env.JWT_REFRESH_SECRET, {
    expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  });

  return { accessToken, refreshToken };
};

const saveRefreshToken = async (userId, refreshToken) => {
  const hashed = await bcrypt.hash(refreshToken, 8);
  await User.findByIdAndUpdate(userId, {
    $push: { refreshTokens: hashed },
  });
};

const rotateRefreshToken = async (oldRefreshToken) => {
  let payload;
  try {
    payload = jwt.verify(oldRefreshToken, process.env.JWT_REFRESH_SECRET);
  } catch {
    throw new ApiError(401, 'Invalid or expired refresh token.');
  }

  const user = await User.findById(payload.sub).select('+refreshTokens');
  if (!user) throw new ApiError(401, 'User not found.');

  // Validate one of stored hashed tokens matches
  let matched = false;
  const validTokens = [];
  for (const hashed of user.refreshTokens) {
    const ok = await bcrypt.compare(oldRefreshToken, hashed);
    if (ok) {
      matched = true;
    } else {
      validTokens.push(hashed);
    }
  }

  if (!matched) throw new ApiError(401, 'Refresh token reuse detected. Please login again.');

  const { accessToken, refreshToken: newRefreshToken } = generateTokens(user._id, user.role);
  const newHashed = await bcrypt.hash(newRefreshToken, 8);
  validTokens.push(newHashed);

  user.refreshTokens = validTokens.slice(-5); // keep last 5 tokens only
  await user.save();

  return { accessToken, refreshToken: newRefreshToken, user };
};

const revokeRefreshToken = async (userId, refreshToken) => {
  const user = await User.findById(userId).select('+refreshTokens');
  if (!user) return;

  const validTokens = [];
  for (const hashed of user.refreshTokens) {
    const ok = await bcrypt.compare(refreshToken, hashed);
    if (!ok) validTokens.push(hashed);
  }
  user.refreshTokens = validTokens;
  await user.save();
};

module.exports = {
  sendOTP,
  verifyOTP,
  verifyGoogleToken,
  generateTokens,
  saveRefreshToken,
  rotateRefreshToken,
  revokeRefreshToken,
};
