const chatService = require('../services/chat.service');
const { ApiResponse, ApiError } = require('../utils/apiResponse');
const { asyncHandler } = require('../utils/helpers');

// GET /api/chat/:requestId/messages
const getMessages = asyncHandler(async (req, res) => {
  const { page, limit } = req.query;
  const result = await chatService.getMessages({
    requestId: req.params.requestId,
    user: req.user,
    page: Number(page) || 1,
    limit: Number(limit) || 50,
  });
  res.json(new ApiResponse(200, result));
});

// POST /api/chat/:requestId/messages
const sendMessage = asyncHandler(async (req, res) => {
  const { message } = req.body;
  if (!message?.trim()) throw new ApiError(400, 'Message cannot be empty.');

  const msg = await chatService.sendMessage({
    requestId: req.params.requestId,
    sender: req.user,
    message: message.trim(),
  });

  res.status(201).json(new ApiResponse(201, msg, 'Message sent.'));
});

module.exports = { getMessages, sendMessage };
