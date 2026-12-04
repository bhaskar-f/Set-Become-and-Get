const mongoose = require('mongoose');
// Site-wide values that the Super Admin edits from the admin panel.
const siteSettingSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  value: { type: mongoose.Schema.Types.Mixed, default: {} },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true, minimize: false });
module.exports = mongoose.models.SiteSetting || mongoose.model('SiteSetting', siteSettingSchema);
