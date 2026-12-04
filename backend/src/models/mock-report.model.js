const mongoose = require('mongoose');
const { Schema } = mongoose;
const report = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true }, slug: { type: String, required: true }, question: { type: Number, required: true },
  text: String, reason: { type: String, required: true }, resolved: { type: Boolean, default: false },
}, { timestamps: true });
report.index({ user: 1, slug: 1, question: 1 }, { unique: true });
module.exports = mongoose.models.MockReport || mongoose.model('MockReport', report);
