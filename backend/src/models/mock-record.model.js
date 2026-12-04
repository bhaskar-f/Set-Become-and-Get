const mongoose = require('mongoose');
const { Schema } = mongoose;
// What a signed-in student answered, kept for their weakness report and mistake notebook.
// visibleFrom keeps a scheduled test out of the report until its answers are public.
const item = new Schema({ index: Number, section: String, topic: String, difficulty: String, chosen: Number, answer: Number, seconds: Number, text: String, options: [String], explanation: String, image: String, learned: Boolean }, { _id: false });
const record = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true }, slug: { type: String, required: true }, title: String, exam: String,
  score: Number, maxScore: Number, negativeMarks: Number, visibleFrom: { type: Date, required: true }, items: [item],
}, { timestamps: true });
record.index({ user: 1, createdAt: -1 });
module.exports = mongoose.models.MockRecord || mongoose.model('MockRecord', record);
