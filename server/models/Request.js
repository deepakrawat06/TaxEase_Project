const mongoose = require('mongoose');

const STATUSES = ['submitted', 'under_review', 'docs_rejected', 'processing', 'filed', 'completed'];

const timelineEventSchema = new mongoose.Schema(
  {
    status: { type: String, enum: STATUSES },
    note: String,
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const requestSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    assignedCA: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },

    type: { type: String, enum: ['GST', 'ITR'], required: true },

    // GST-specific
    gstSubtype: {
      type: String,
      enum: ['GSTR-1', 'GSTR-3B', 'GSTR-9', 'GST_REGISTRATION', null],
      default: null,
    },

    // ITR-specific
    itrSubtype: {
      type: String,
      enum: ['ITR-1', 'ITR-2', 'ITR-3', 'ITR-4', null],
      default: null,
    },

    financialYear: { type: String, required: true }, // e.g. "2024-25"

    status: {
      type: String,
      enum: STATUSES,
      default: 'submitted',
    },

    timeline: [timelineEventSchema], // full history

    description: { type: String },
    adminNote: { type: String }, // note from CA/admin for user
    rejectionReason: { type: String },

    documents: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Document' }],

    // Checklist tracking
    checklist: [
      {
        docName: String,
        required: Boolean,
        uploaded: { type: Boolean, default: false },
      },
    ],

    isPaid: { type: Boolean, default: false },
    payment: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment' },
  },
  { timestamps: true }
);

// Auto-push to timeline on status change
requestSchema.pre('save', function (next) {
  if (this.isModified('status')) {
    this.timeline.push({ status: this.status });
  }
  next();
});

module.exports = mongoose.model('Request', requestSchema);
module.exports.STATUSES = STATUSES;
