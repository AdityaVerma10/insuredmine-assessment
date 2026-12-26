const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    firstName: { type: String, required: true, trim: true },
    dob: Date,
    address: String,
    phoneNumber: String,
    state: String,
    zipCode: String,
    email: String,
    gender: String,
    userType: String,
    accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'Account', index: true },
    // First name + email + DOB. The dataset has different people sharing an email,
    // so email alone cannot identify a user.
    identityKey: { type: String, required: true, unique: true, select: false },
  },
  { timestamps: true, collection: 'users' }
);

module.exports = mongoose.model('User', userSchema);
