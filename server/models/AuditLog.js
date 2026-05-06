const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema(
  {
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // who did it
    actorRole: { type: String },
    action: { type: String, required: true }, // e.g. 'STATUS_UPDATED', 'DOC_APPROVED'
    target: {
      model: { type: String }, // 'Request', 'Document', 'User'
      id: { type: mongoose.Schema.Types.ObjectId },
    },
    meta: { type: mongoose.Schema.Types.Mixed }, // extra context (old val, new val)
    ip: { type: String },
  },
  { timestamps: true }
);

auditLogSchema.index({ 'target.id': 1 });
auditLogSchema.index({ actor: 1 });
auditLogSchema.index({ createdAt: -1 });

module.exports = mongoose.model('AuditLog', auditLogSchema);
