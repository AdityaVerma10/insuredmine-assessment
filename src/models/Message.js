const mongoose = require('mongoose');

// Final destination of a scheduled message. A document appears here only once it is due.
const messageSchema = new mongoose.Schema(
  {
    message: { type: String, required: true },
    scheduledFor: { type: Date, required: true },
    // Unique, so retrying a delivery cannot insert the same message twice.
    scheduledMessageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ScheduledMessage',
      required: true,
      unique: true,
    },
  },
  { timestamps: { createdAt: 'insertedAt', updatedAt: false }, collection: 'messages' }
);

module.exports = mongoose.model('Message', messageSchema);
