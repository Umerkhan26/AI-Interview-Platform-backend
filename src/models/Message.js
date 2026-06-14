const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema(
  {
    job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job' },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    body: { type: String, required: true },
    isRead: { type: Boolean, default: false },
    threadKey: { type: String, required: true, index: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Message', messageSchema);
