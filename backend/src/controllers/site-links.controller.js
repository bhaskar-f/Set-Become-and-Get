const { z } = require('zod');
const SiteSetting = require('../models/site-setting.model');
const { success } = require('../utils/http');

// Each icon may only point at its own service, so a mistake cannot send visitors elsewhere.
const PLATFORMS = {
  whatsapp: ['whatsapp.com', 'wa.me', 'chat.whatsapp.com'],
  telegram: ['t.me', 'telegram.me'],
  youtube: ['youtube.com', 'youtu.be'],
  instagram: ['instagram.com'],
  facebook: ['facebook.com', 'fb.com'],
  x: ['x.com', 'twitter.com'],
  linkedin: ['linkedin.com'],
};
const KEY = 'social-links';

function allowed(value, hosts) {
  try {
    const url = new URL(value);
    const host = url.hostname.replace(/^www\./, '');
    return url.protocol === 'https:' && !url.username && hosts.includes(host);
  } catch { return false; }
}
const schema = z.object(Object.fromEntries(Object.entries(PLATFORMS).map(([name, hosts]) => [
  name,
  z.string().trim().max(300).refine((value) => value === '' || allowed(value, hosts), `Use an https:// link on ${hosts[0]}.`).optional(),
]))).strict();

const clean = (value = {}) => Object.fromEntries(Object.entries(PLATFORMS).map(([name, hosts]) => [name, allowed(value[name], hosts) ? value[name] : '']));

const get = async (req, res) => {
  const item = await SiteSetting.findOne({ key: KEY }).lean();
  res.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=86400');
  success(res, clean(item?.value));
};
const save = async (req, res) => {
  const item = await SiteSetting.findOneAndUpdate(
    { key: KEY },
    { $set: { value: clean(req.body), updatedBy: req.user._id } },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  ).lean();
  success(res, clean(item.value));
};
module.exports = { get, save, schema, PLATFORMS };
