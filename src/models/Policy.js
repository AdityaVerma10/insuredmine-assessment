const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

const policySchema = new mongoose.Schema(
  {
    policyNumber: { type: String, required: true, unique: true, trim: true },
    policyStartDate: { type: Date, required: true },
    policyEndDate: { type: Date, required: true },
    categoryId: { type: ObjectId, ref: 'Category', required: true },
    carrierId: { type: ObjectId, ref: 'Carrier', required: true },
    userId: { type: ObjectId, ref: 'User', required: true, index: true },
    agentId: { type: ObjectId, ref: 'Agent', required: true },
  },
  { timestamps: true, collection: 'policies' }
);

module.exports = mongoose.model('Policy', policySchema);
