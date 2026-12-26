const mongoose = require('mongoose');

// A message waiting for its delivery time. Kept in MongoDB so it survives restarts.
const scheduledMessageSchema = new mongoose.Schema(
  {
    message: { type: String, required: true },
    scheduledFor: { type: Date, required: true },
    timezone: { type: String, required: true },
    status: { type: String, enum: ['pending', 'delivered'], default: 'pending' },
    deliveredAt: Date,
  },
  { timestamps: true, collection: 'scheduled_messages' }
);

scheduledMessageSchema.index({ status: 1, scheduledFor: 1 });

module.exports = mongoose.model('ScheduledMessage', scheduledMessageSchema);
