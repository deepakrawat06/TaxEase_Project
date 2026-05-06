const User = require('../models/User');
const Request = require('../models/Request');
const filingService = require('../services/filing.service');
const auditService = require('../services/audit.service');
const { ApiResponse, ApiError } = require('../utils/apiResponse');
const { asyncHandler } = require('../utils/helpers');

// GET /api/admin/users
const getAllUsers = asyncHandler(async (req, res) => {
  const { role, page = 1, limit = 20, search } = req.query;
  const filter = {};
  if (role) filter.role = role;
  if (search) filter.$or = [{ name: /search/i }, { email: /search/i }];

  const [users, total] = await Promise.all([
    User.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit))
      .select('-password -refreshTokens -pan -aadhaar'),
    User.countDocuments(filter),
  ]);

  res.json(new ApiResponse(200, { users, total, page: Number(page), pages: Math.ceil(total / limit) }));
});

// GET /api/admin/requests
const getAllRequests = asyncHandler(async (req, res) => {
  const { status, type, caId, page = 1, limit = 20 } = req.query;
  const filter = {};
  if (status) filter.status = status;
  if (type) filter.type = type;
  if (caId) filter.assignedCA = caId;

  const [requests, total] = await Promise.all([
    Request.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit))
      .populate('user', 'name email')
      .populate('assignedCA', 'name email'),
    Request.countDocuments(filter),
  ]);

  res.json(new ApiResponse(200, { requests, total, page: Number(page), pages: Math.ceil(total / limit) }));
});

// PATCH /api/admin/requests/:id/status
const updateRequestStatus = asyncHandler(async (req, res) => {
  const { status, note } = req.body;
  if (!status) throw new ApiError(400, 'status is required.');

  const request = await filingService.updateStatus({
    requestId: req.params.id,
    newStatus: status,
    note,
    updatedBy: req.user,
  });

  res.json(new ApiResponse(200, request, 'Status updated.'));
});

// PATCH /api/admin/requests/:id/assign-ca
const assignCA = asyncHandler(async (req, res) => {
  const { caId } = req.body;
  if (!caId) throw new ApiError(400, 'caId is required.');

  const request = await filingService.assignCA({
    requestId: req.params.id,
    caId,
    assignedBy: req.user,
  });

  res.json(new ApiResponse(200, request, 'CA assigned.'));
});

// PATCH /api/admin/documents/:docId/review
const reviewDocument = asyncHandler(async (req, res) => {
  const { action, reason } = req.body;
  if (!['approve', 'reject'].includes(action)) {
    throw new ApiError(400, 'action must be "approve" or "reject".');
  }
  if (action === 'reject' && !reason) {
    throw new ApiError(400, 'reason is required for rejection.');
  }

  const doc = await filingService.reviewDocument({
    documentId: req.params.docId,
    action,
    reason,
    reviewedBy: req.user,
  });

  res.json(new ApiResponse(200, doc, `Document ${action}d.`));
});

// PATCH /api/admin/users/:id/role
const updateUserRole = asyncHandler(async (req, res) => {
  const { role } = req.body;
  if (!['user', 'ca', 'admin'].includes(role)) throw new ApiError(400, 'Invalid role.');

  const user = await User.findByIdAndUpdate(req.params.id, { role }, { new: true });
  if (!user) throw new ApiError(404, 'User not found.');

  await auditService.log({
    actor: req.user,
    action: 'ROLE_UPDATED',
    target: { model: 'User', id: user._id },
    meta: { newRole: role },
    ip: req.ip,
  });

  res.json(new ApiResponse(200, user.toSafeObject(), 'Role updated.'));
});

// GET /api/admin/audit-logs
const getAuditLogs = asyncHandler(async (req, res) => {
  const { targetId, actorId, page, limit } = req.query;
  const result = await auditService.getLogs({ targetId, actorId, page, limit });
  res.json(new ApiResponse(200, result));
});

module.exports = {
  getAllUsers,
  getAllRequests,
  updateRequestStatus,
  assignCA,
  reviewDocument,
  updateUserRole,
  getAuditLogs,
};
