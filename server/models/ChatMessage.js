const mongoose = require('mongoose');

const chatMessageSchema = new mongoose.Schema(
  {
    request: { type: mongoose.Schema.Types.ObjectId, ref: 'Request', required: true },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    senderRole: { type: String },
    message: { type: String, required: true, maxlength: 2000 },
    isRead: { type: Boolean, default: false },
    readAt: { type: Date },
    attachmentUrl: { type: String }, // optional file in chat
  },
  { timestamps: true }
);

chatMessageSchema.index({ request: 1, createdAt: 1 });

module.exports = mongoose.model('ChatMessage', chatMessageSchema);
