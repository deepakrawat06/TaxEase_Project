const mongoose = require('mongoose');

const documentSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    request: { type: mongoose.Schema.Types.ObjectId, ref: 'Request', required: true },

    name: { type: String, required: true }, // "PAN Card", "Form 16" etc.
    originalName: { type: String },
    mimeType: { type: String },
    sizeBytes: { type: Number },

    s3Key: { type: String, required: true }, // private key in S3
    s3Bucket: { type: String, required: true },

    isEncrypted: { type: Boolean, default: true },

    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
    },

    rejectionReason: { type: String },

    // Track who last reviewed
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },

    // Re-upload tracking
    version: { type: Number, default: 1 },
    previousVersions: [
      {
        s3Key: String,
        uploadedAt: Date,
        rejectionReason: String,
      },
    ],
  },
  { timestamps: true }
);

module.exports = mongoose.model('Document', documentSchema);
