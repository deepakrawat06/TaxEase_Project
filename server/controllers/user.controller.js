const User = require('../models/User');
const Request = require('../models/Request');
const { ApiResponse, ApiError } = require('../utils/apiResponse');
const { asyncHandler } = require('../utils/helpers');
const { encrypt, decrypt } = require('../utils/encryption');
const auditService = require('../services/audit.service');

// GET /api/user/profile
const getProfile = asyncHandler(async (req, res) => {
  const user = req.user.toSafeObject();
  res.json(new ApiResponse(200, user));
});

// PATCH /api/user/profile
const updateProfile = asyncHandler(async (req, res) => {
  const { name, phone, notifyEmail, notifyWhatsapp, pan, aadhaar } = req.body;

  const user = await User.findById(req.user._id);

  if (name) user.name = name;
  if (phone) user.phone = phone;
  if (notifyEmail !== undefined) user.notifyEmail = notifyEmail;
  if (notifyWhatsapp !== undefined) user.notifyWhatsapp = notifyWhatsapp;

  // Encrypt sensitive fields before saving
  if (pan) user.pan = encrypt(pan);
  if (aadhaar) user.aadhaar = encrypt(aadhaar);

  await user.save();

  await auditService.log({
    actor: req.user,
    action: 'PROFILE_UPDATED',
    target: { model: 'User', id: user._id },
    ip: req.ip,
  });

  res.json(new ApiResponse(200, user.toSafeObject(), 'Profile updated.'));
});

// GET /api/user/profile/sensitive  (returns decrypted PAN/Aadhaar for owner)
const getSensitiveData = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  res.json(
    new ApiResponse(200, {
      pan: user.pan ? decrypt(user.pan) : null,
      aadhaar: user.aadhaar ? decrypt(user.aadhaar) : null,
    })
  );
});

// GET /api/user/requests  - user's filing requests
const getMyRequests = asyncHandler(async (req, res) => {
  const { status, type, page = 1, limit = 10 } = req.query;
  const filter = { user: req.user._id };
  if (status) filter.status = status;
  if (type) filter.type = type;

  const [requests, total] = await Promise.all([
    Request.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit))
      .populate('assignedCA', 'name email')
      .populate('documents', 'name status'),
    Request.countDocuments(filter),
  ]);

  res.json(
    new ApiResponse(200, { requests, total, page: Number(page), pages: Math.ceil(total / limit) })
  );
});

// GET /api/user/requests/:id
const getRequestById = asyncHandler(async (req, res) => {
  const request = await Request.findOne({ _id: req.params.id, user: req.user._id })
    .populate('assignedCA', 'name email')
    .populate('documents')
    .populate('timeline.updatedBy', 'name role');

  if (!request) throw new ApiError(404, 'Request not found.');
  res.json(new ApiResponse(200, request));
});

module.exports = { getProfile, updateProfile, getSensitiveData, getMyRequests, getRequestById };
