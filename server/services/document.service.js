const {
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const s3 = require('../config/s3');
const Document = require('../models/Document');
const { ApiError } = require('../utils/apiResponse');
const logger = require('../utils/logger');
const crypto = require('crypto');

const BUCKET = process.env.S3_BUCKET_NAME;
const SIGNED_URL_TTL = 15 * 60; // 15 minutes

// ─── Upload ───────────────────────────────────────────────────────────────────

const uploadDocument = async ({ file, userId, requestId, docName }) => {
  const ext = file.originalname.split('.').pop();
  const s3Key = `users/${userId}/requests/${requestId}/${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;

  await s3.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: s3Key,
      Body: file.buffer,
      ContentType: file.mimetype,
      ServerSideEncryption: 'AES256',
      Metadata: {
        userId: String(userId),
        requestId: String(requestId),
        originalName: file.originalname,
      },
    })
  );

  const doc = await Document.create({
    user: userId,
    request: requestId,
    name: docName || file.originalname,
    originalName: file.originalname,
    mimeType: file.mimetype,
    sizeBytes: file.size,
    s3Key,
    s3Bucket: BUCKET,
    isEncrypted: true,
    status: 'pending',
  });

  logger.info(`Document uploaded: ${s3Key}`);
  return doc;
};

// ─── Re-upload (new version) ─────────────────────────────────────────────────

const reUploadDocument = async ({ file, documentId, userId }) => {
  const doc = await Document.findById(documentId);
  if (!doc) throw new ApiError(404, 'Document not found.');
  if (String(doc.user) !== String(userId)) throw new ApiError(403, 'Access denied.');
  if (doc.status !== 'rejected') throw new ApiError(400, 'Only rejected documents can be re-uploaded.');

  // Archive old version
  doc.previousVersions.push({
    s3Key: doc.s3Key,
    uploadedAt: doc.updatedAt,
    rejectionReason: doc.rejectionReason,
  });

  const ext = file.originalname.split('.').pop();
  const s3Key = `users/${userId}/requests/${doc.request}/${Date.now()}-reupload.${ext}`;

  await s3.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: s3Key,
      Body: file.buffer,
      ContentType: file.mimetype,
      ServerSideEncryption: 'AES256',
    })
  );

  doc.s3Key = s3Key;
  doc.status = 'pending';
  doc.rejectionReason = undefined;
  doc.version += 1;
  await doc.save();

  return doc;
};

// ─── Presigned URL (temporary read access) ───────────────────────────────────

const getPresignedUrl = async (documentId, requestingUser) => {
  const doc = await Document.findById(documentId).populate('user', '_id');
  if (!doc) throw new ApiError(404, 'Document not found.');

  // Access: owner, assigned CA, or admin
  const isOwner = String(doc.user._id) === String(requestingUser._id);
  const isPrivileged = ['ca', 'admin'].includes(requestingUser.role);
  if (!isOwner && !isPrivileged) throw new ApiError(403, 'Access denied.');

  const url = await getSignedUrl(
    s3,
    new GetObjectCommand({ Bucket: doc.s3Bucket, Key: doc.s3Key }),
    { expiresIn: SIGNED_URL_TTL }
  );

  return { url, expiresIn: SIGNED_URL_TTL, document: doc };
};

// ─── Delete ───────────────────────────────────────────────────────────────────

const deleteDocument = async (documentId, requestingUser) => {
  const doc = await Document.findById(documentId);
  if (!doc) throw new ApiError(404, 'Document not found.');
  if (String(doc.user) !== String(requestingUser._id) && requestingUser.role !== 'admin') {
    throw new ApiError(403, 'Access denied.');
  }

  await s3.send(new DeleteObjectCommand({ Bucket: doc.s3Bucket, Key: doc.s3Key }));
  await doc.deleteOne();
  logger.info(`Document deleted: ${doc.s3Key}`);
};

module.exports = { uploadDocument, reUploadDocument, getPresignedUrl, deleteDocument };
