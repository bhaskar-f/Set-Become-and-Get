const mongoose = require('mongoose');
const { Schema } = mongoose;
const question = new Schema({ text: String, options: [String], answer: Number, explanation: String, topic: String, difficulty: String, image: String }, { _id: false });
const section = new Schema({ name: String, minutes: Number, questions: [question] }, { _id: false });
const mockTest = new Schema({
  slug: { type: String, required: true, unique: true },
  title: { type: String, required: true }, exam: String, instructions: [String],
  durationMinutes: { type: Number, required: true }, marksCorrect: { type: Number, default: 1 }, negativeMarks: { type: Number, default: 0 },
  kind: { type: String, enum: ['practice','daily','weekly'], default: 'practice' }, date: String, startTime: String, windowHours: Number,
  sections: [section], published: { type: Boolean, default: false },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });
module.exports = mongoose.models.MockTest || mongoose.model('MockTest', mockTest);
