const mongoose = require('mongoose');
const { Schema } = mongoose;
// One ranked attempt per user per scheduled test.
const attempt = new Schema({
  slug: { type: String, required: true }, kind: String, date: String,
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  displayName: String, startedAt: { type: Date, required: true }, deadline: { type: Date, required: true },
  submittedAt: Date, answers: Schema.Types.Mixed, times: Schema.Types.Mixed, score: Number, maxScore: Number, correct: Number, wrong: Number, timeSeconds: Number, ranked: Boolean,
}, { timestamps: true });
attempt.index({ slug: 1, user: 1 }, { unique: true });
attempt.index({ slug: 1, ranked: 1, score: -1, timeSeconds: 1 });
module.exports = mongoose.models.MockAttempt || mongoose.model('MockAttempt', attempt);
