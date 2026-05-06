const ChatMessage = require('../models/ChatMessage');
const Request = require('../models/Request');
const User = require('../models/User');
const { ApiError } = require('../utils/apiResponse');
const { notify } = require('./notification.service');

const canAccessChat = async (requestId, user) => {
  const request = await Request.findById(requestId);
  if (!request) throw new ApiError(404, 'Request not found.');

  const isOwner = String(request.user) === String(user._id);
  const isAssignedCA = String(request.assignedCA) === String(user._id);
  const isAdmin = user.role === 'admin';

  if (!isOwner && !isAssignedCA && !isAdmin) {
    throw new ApiError(403, 'Access denied to this chat.');
  }
  return request;
};

const sendMessage = async ({ requestId, sender, message }) => {
  await canAccessChat(requestId, sender);

  const msg = await ChatMessage.create({
    request: requestId,
    sender: sender._id,
    senderRole: sender.role,
    message,
  });

  // Notify the other party
  const request = await Request.findById(requestId).populate('user assignedCA');
  const recipient = String(request.user._id) === String(sender._id)
    ? request.assignedCA
    : request.user;

  if (recipient) {
    const recipientUser = await User.findById(recipient._id);
    await notify.newMessage(recipientUser, sender.name || sender.email);
  }

  return msg.populate('sender', 'name email avatar role');
};

const getMessages = async ({ requestId, user, page = 1, limit = 50 }) => {
  await canAccessChat(requestId, user);

  const [messages, total] = await Promise.all([
    ChatMessage.find({ request: requestId })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('sender', 'name email avatar role'),
    ChatMessage.countDocuments({ request: requestId }),
  ]);

  // Mark as read
  await ChatMessage.updateMany(
    { request: requestId, sender: { $ne: user._id }, isRead: false },
    { isRead: true, readAt: new Date() }
  );

  return { messages: messages.reverse(), total, page, pages: Math.ceil(total / limit) };
};

module.exports = { sendMessage, getMessages, canAccessChat };
