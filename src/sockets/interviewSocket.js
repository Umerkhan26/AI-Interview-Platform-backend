const jwt = require('jsonwebtoken');
const User = require('../models/User');

const setupInterviewSocket = (io) => {
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('Authentication required'));

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id);
      if (!user) return next(new Error('User not found'));

      socket.user = user;
      next();
    } catch {
      next(new Error('Authentication failed'));
    }
  });

  io.on('connection', (socket) => {
    console.log(`User connected: ${socket.user.name}`);
    socket.join(`user-${socket.user._id.toString()}`);

    socket.on('join-interview', (interviewId) => {
      socket.join(`interview-${interviewId}`);
      socket.emit('interview-joined', { interviewId });
    });

    socket.on('timer-update', ({ interviewId, questionIndex, timeRemaining }) => {
      socket.to(`interview-${interviewId}`).emit('timer-sync', { questionIndex, timeRemaining });
    });

    socket.on('question-change', ({ interviewId, questionIndex }) => {
      socket.to(`interview-${interviewId}`).emit('question-sync', { questionIndex });
    });

    socket.on('disconnect', () => {
      console.log(`User disconnected: ${socket.user.name}`);
    });
  });
};

module.exports = setupInterviewSocket;
