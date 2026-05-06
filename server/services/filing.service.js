const Request = require('../models/Request');
const Document = require('../models/Document');
const User = require('../models/User');
const { ApiError } = require('../utils/apiResponse');
const auditService = require('./audit.service');
const { notify } = require('./notification.service');

// ─── Document Checklists ──────────────────────────────────────────────────────

const CHECKLISTS = {
  GST: {
    GST_REGISTRATION: [
      { docName: 'PAN Card', required: true },
      { docName: 'Aadhaar Card', required: true },
      { docName: 'Proof of Business Address', required: true },
      { docName: 'Bank Account Statement', required: true },
      { docName: 'Photograph', required: true },
    ],
    'GSTR-1': [
      { docName: 'Sales Invoices', required: true },
      { docName: 'GSTIN Certificate', required: true },
      { docName: 'E-way Bills (if applicable)', required: false },
    ],
    'GSTR-3B': [
      { docName: 'Purchase Invoices', required: true },
      { docName: 'Sales Invoices', required: true },
      { docName: 'GSTIN Certificate', required: true },
    ],
    'GSTR-9': [
      { docName: 'Annual Purchase Summary', required: true },
      { docName: 'Annual Sales Summary', required: true },
      { docName: 'ITC Ledger', required: true },
      { docName: 'GSTIN Certificate', required: true },
    ],
  },
  ITR: {
    'ITR-1': [
      { docName: 'PAN Card', required: true },
      { docName: 'Aadhaar Card', required: true },
      { docName: 'Form 16', required: true },
      { docName: 'Bank Interest Certificate', required: false },
      { docName: 'Investment Proofs (80C/80D)', required: false },
    ],
    'ITR-2': [
      { docName: 'PAN Card', required: true },
      { docName: 'Aadhaar Card', required: true },
      { docName: 'Form 16', required: true },
      { docName: 'Capital Gains Statement', required: true },
      { docName: 'Foreign Income Details (if any)', required: false },
    ],
    'ITR-3': [
      { docName: 'PAN Card', required: true },
      { docName: 'Aadhaar Card', required: true },
      { docName: 'P&L Statement', required: true },
      { docName: 'Balance Sheet', required: true },
      { docName: 'Bank Statements (all accounts)', required: true },
      { docName: 'Form 26AS', required: true },
    ],
    'ITR-4': [
      { docName: 'PAN Card', required: true },
      { docName: 'Aadhaar Card', required: true },
      { docName: 'Bank Statements', required: true },
      { docName: 'Form 26AS', required: true },
    ],
  },
};

const getChecklist = (type, subtype) => {
  return CHECKLISTS[type]?.[subtype] || [];
};

// ─── Create Request ───────────────────────────────────────────────────────────

const createRequest = async (userId, data) => {
  const { type, subtype, financialYear, description } = data;

  const subtypeKey = type === 'GST' ? 'gstSubtype' : 'itrSubtype';
  const checklist = getChecklist(type, subtype);

  const request = await Request.create({
    user: userId,
    type,
    [subtypeKey]: subtype,
    financialYear,
    description,
    status: 'submitted',
    checklist,
    timeline: [{ status: 'submitted' }],
  });

  return request;
};

// ─── Update Status (Admin/CA) ─────────────────────────────────────────────────

const updateStatus = async ({ requestId, newStatus, note, updatedBy }) => {
  const request = await Request.findById(requestId).populate('user');
  if (!request) throw new ApiError(404, 'Request not found.');

  const oldStatus = request.status;
  request.status = newStatus;
  request.adminNote = note || request.adminNote;
  request.timeline.push({ status: newStatus, note, updatedBy: updatedBy._id });

  await request.save();

  // Notify user
  await notify.statusUpdated(request.user, request, newStatus);

  // Audit
  await auditService.log({
    actor: updatedBy,
    action: 'STATUS_UPDATED',
    target: { model: 'Request', id: request._id },
    meta: { from: oldStatus, to: newStatus, note },
  });

  return request;
};

// ─── Assign CA ────────────────────────────────────────────────────────────────

const assignCA = async ({ requestId, caId, assignedBy }) => {
  const [request, ca] = await Promise.all([
    Request.findById(requestId),
    User.findOne({ _id: caId, role: 'ca' }),
  ]);

  if (!request) throw new ApiError(404, 'Request not found.');
  if (!ca) throw new ApiError(404, 'CA not found.');

  request.assignedCA = caId;
  await request.save();

  await auditService.log({
    actor: assignedBy,
    action: 'CA_ASSIGNED',
    target: { model: 'Request', id: request._id },
    meta: { caId, caName: ca.name },
  });

  return request;
};

// ─── Approve / Reject Document ────────────────────────────────────────────────

const reviewDocument = async ({ documentId, action, reason, reviewedBy }) => {
  const doc = await Document.findById(documentId).populate('user').populate('request');
  if (!doc) throw new ApiError(404, 'Document not found.');

  doc.status = action === 'approve' ? 'approved' : 'rejected';
  doc.rejectionReason = action === 'reject' ? reason : undefined;
  doc.reviewedBy = reviewedBy._id;
  doc.reviewedAt = new Date();
  await doc.save();

  // Update checklist on request
  await Request.findOneAndUpdate(
    { _id: doc.request._id, 'checklist.docName': doc.name },
    { $set: { 'checklist.$.uploaded': action === 'approve' } }
  );

  // Notify user if rejected
  if (action === 'reject') {
    await notify.docRejected(doc.user, doc.request, doc);
  }

  await auditService.log({
    actor: reviewedBy,
    action: action === 'approve' ? 'DOC_APPROVED' : 'DOC_REJECTED',
    target: { model: 'Document', id: doc._id },
    meta: { reason, docName: doc.name },
  });

  return doc;
};

module.exports = {
  getChecklist,
  createRequest,
  updateStatus,
  assignCA,
  reviewDocument,
};
