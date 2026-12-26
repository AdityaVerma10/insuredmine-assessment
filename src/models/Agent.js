const mongoose = require('mongoose');

const agentSchema = new mongoose.Schema(
  {
    agentName: { type: String, required: true, trim: true },
    // Lowercased name, so "Acme" and "ACME" are stored once.
    nameKey: { type: String, required: true, unique: true, select: false },
  },
  { timestamps: true, collection: 'agents' }
);

module.exports = mongoose.model('Agent', agentSchema);
