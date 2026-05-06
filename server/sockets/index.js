const jwt = require('jsonwebtoken');
const User = require('../models/User');
const chatService = require('../services/chat.service');
const logger = require('../utils/logger');

const initSocket = (io) => {
  // Auth middleware for socket connections
  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.split(' ')[1];
    if (!token) return next(new Error('Authentication required'));

    try {
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(payload.sub).select('-password -refreshTokens');
      if (!user) return next(new Error('User not found'));
      socket.user = user;
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    logger.info(`Socket connected: ${socket.user.email}`);

    // Join personal room for notifications
    socket.join(`user:${socket.user._id}`);

    // Join a request's chat room
    socket.on('join:request', (requestId) => {
      socket.join(`request:${requestId}`);
      logger.info(`${socket.user.email} joined request room: ${requestId}`);
    });

    socket.on('leave:request', (requestId) => {
      socket.leave(`request:${requestId}`);
    });

    // Real-time chat message
    socket.on('chat:send', async ({ requestId, message }, ack) => {
      try {
        const msg = await chatService.sendMessage({
          requestId,
          sender: socket.user,
          message,
        });

        // Broadcast to everyone in the request room
        io.to(`request:${requestId}`).emit('chat:message', msg);

        if (ack) ack({ success: true, message: msg });
      } catch (err) {
        logger.error(`Socket chat error: ${err.message}`);
        if (ack) ack({ success: false, error: err.message });
      }
    });

    // Typing indicator
    socket.on('chat:typing', ({ requestId }) => {
      socket.to(`request:${requestId}`).emit('chat:typing', {
        userId: socket.user._id,
        name: socket.user.name,
      });
    });

    socket.on('disconnect', () => {
      logger.info(`Socket disconnected: ${socket.user.email}`);
    });
  });

  // Export helper to emit status updates from services
  io.emitStatusUpdate = (userId, requestId, status) => {
    io.to(`user:${userId}`).emit('request:status', { requestId, status });
  };
};

module.exports = initSocket;
