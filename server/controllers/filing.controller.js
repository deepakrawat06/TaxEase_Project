const filingService = require('../services/filing.service');
const documentService = require('../services/document.service');
const { ApiResponse, ApiError } = require('../utils/apiResponse');
const { asyncHandler } = require('../utils/helpers');
const { z } = require('zod');

const createRequestSchema = z.object({
  type: z.enum(['GST', 'ITR']),
  subtype: z.string(),
  financialYear: z.string().regex(/^\d{4}-\d{2}$/, 'Format: 2024-25'),
  description: z.string().optional(),
});

// POST /api/filing/request
const createRequest = asyncHandler(async (req, res) => {
  const parsed = createRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new ApiError(400, 'Validation failed', parsed.error.errors.map((e) => e.message));
  }

  const request = await filingService.createRequest(req.user._id, parsed.data);
  res.status(201).json(new ApiResponse(201, request, 'Filing request submitted.'));
});

// GET /api/filing/checklist?type=GST&subtype=GSTR-1
const getChecklist = asyncHandler(async (req, res) => {
  const { type, subtype } = req.query;
  if (!type || !subtype) throw new ApiError(400, 'type and subtype are required.');

  const checklist = filingService.getChecklist(type, subtype);
  res.json(new ApiResponse(200, checklist));
});

// POST /api/filing/request/:id/documents  - upload document to a request
const uploadDocument = asyncHandler(async (req, res) => {
  if (!req.file) throw new ApiError(400, 'No file uploaded.');
  const { docName } = req.body;

  const doc = await documentService.uploadDocument({
    file: req.file,
    userId: req.user._id,
    requestId: req.params.id,
    docName,
  });

  res.status(201).json(new ApiResponse(201, doc, 'Document uploaded.'));
});

// POST /api/filing/documents/:docId/reupload
const reUploadDocument = asyncHandler(async (req, res) => {
  if (!req.file) throw new ApiError(400, 'No file uploaded.');

  const doc = await documentService.reUploadDocument({
    file: req.file,
    documentId: req.params.docId,
    userId: req.user._id,
  });

  res.json(new ApiResponse(200, doc, 'Document re-uploaded.'));
});

// GET /api/filing/documents/:docId/url
const getDocumentUrl = asyncHandler(async (req, res) => {
  const result = await documentService.getPresignedUrl(req.params.docId, req.user);
  res.json(new ApiResponse(200, result));
});

module.exports = { createRequest, getChecklist, uploadDocument, reUploadDocument, getDocumentUrl };
