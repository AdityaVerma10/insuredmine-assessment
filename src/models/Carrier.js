const mongoose = require('mongoose');

const carrierSchema = new mongoose.Schema(
  {
    companyName: { type: String, required: true, trim: true },
    // Lowercased name, so "Acme" and "ACME" are stored once.
    nameKey: { type: String, required: true, unique: true, select: false },
  },
  { timestamps: true, collection: 'carriers' }
);

module.exports = mongoose.model('Carrier', carrierSchema);
