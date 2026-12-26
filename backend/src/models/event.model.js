const mongoose = require('mongoose');
const { Schema } = mongoose;
const user = { type: Schema.Types.ObjectId, ref: 'User' };
// Get Set Type: one entry per account, its timed attempts, and the paragraphs people type.
const entry = new Schema({
  user: { ...user, required: true, unique: true },
  name: { type: String, required: true, maxlength: 20 },
  device: { type: String, enum: ['phone', 'keyboard'], required: true },
  avatar: { type: Number, min: 0, max: 9, default: 0 },
  agreedAt: { type: Date, required: true },
  status: { type: String, enum: ['active', 'removed'], default: 'active' },
  removedReason: String,
  best: { type: new Schema({ wpm: Number, accuracy: Number, at: Date, attempt: Schema.Types.ObjectId, flagged: Boolean }, { _id: false }), default: undefined },
  finalist: { type: Boolean, default: false },
  place: Number,
  reminders: { type: Boolean, default: true },
  reminded: [String], // which reminder emails have gone, so nobody gets one twice
}, { timestamps: true });
entry.index({ status: 1, device: 1, 'best.wpm': -1 });
entry.index({ finalist: 1 });

const attempt = new Schema({
  entry: { type: Schema.Types.ObjectId, ref: 'EventEntry', required: true },
  round: { type: String, enum: ['qualify', 'practice', 'final'], required: true },
  number: { type: Number, required: true },
  device: String,
  text: { type: String, required: true },
  startsAt: { type: Date, required: true },
  endsAt: { type: Date, required: true },
  typed: { type: String, default: '' },
  samples: [{ _id: false, t: Number, n: Number }],
  signals: Schema.Types.Mixed,
  live: Schema.Types.Mixed,
  finishedAt: Date,
  wpm: Number, accuracy: Number,
  flags: [String],
  voided: { type: Boolean, default: false },
}, { timestamps: true });
attempt.index({ entry: 1, round: 1, number: 1 }, { unique: true });
attempt.index({ round: 1, finishedAt: 1, endsAt: 1 });

const text = new Schema({ pool: { type: String, enum: ['qualify', 'practice', 'final'], required: true, index: true }, body: { type: String, required: true, maxlength: 2000 }, addedBy: user }, { timestamps: true });

// One typed piece of the shared message. Nothing about the person who typed it is kept.
const word = new Schema({ message: { type: String, required: true }, i: { type: Number, required: true } }, { timestamps: true });
word.index({ message: 1, i: 1 }, { unique: true });

module.exports = {
  EventWord: mongoose.models.EventWord || mongoose.model('EventWord', word),
  EventEntry: mongoose.models.EventEntry || mongoose.model('EventEntry', entry),
  EventAttempt: mongoose.models.EventAttempt || mongoose.model('EventAttempt', attempt),
  EventText: mongoose.models.EventText || mongoose.model('EventText', text),
};
