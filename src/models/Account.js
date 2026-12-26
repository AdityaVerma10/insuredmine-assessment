const mongoose = require('mongoose');

const accountSchema = new mongoose.Schema(
  {
    accountName: { type: String, required: true, trim: true },
    // Lowercased name, so "Acme" and "ACME" are stored once.
    nameKey: { type: String, required: true, unique: true, select: false },
  },
  { timestamps: true, collection: 'accounts' }
);

module.exports = mongoose.model('Account', accountSchema);
