const mongoose = require('mongoose');

// Policy category, also called line of business (LOB).
const categorySchema = new mongoose.Schema(
  {
    categoryName: { type: String, required: true, trim: true },
    // Lowercased name, so "Acme" and "ACME" are stored once.
    nameKey: { type: String, required: true, unique: true, select: false },
  },
  { timestamps: true, collection: 'categories' }
);

module.exports = mongoose.model('Category', categorySchema);
