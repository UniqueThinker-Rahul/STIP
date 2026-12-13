const mongoose = require('mongoose');

const SystemConfigSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  value: { type: Object, required: true }
}, { timestamps: true });

const SystemConfig = mongoose.models.SystemConfig || mongoose.model('SystemConfig', SystemConfigSchema);

const DEFAULT_SYSTEM_PASSWORD = 'STIP@2026';

/**
 * Fetches the active system default password from MongoDB, falling back to DEFAULT_SYSTEM_PASSWORD.
 */
async function getSystemDefaultPassword() {
  const doc = await SystemConfig.findOne({ key: 'system_default_password' });
  const saved = typeof doc?.value === 'string'
    ? doc.value
    : doc?.value?.defaultPassword;
  return (typeof saved === 'string' && saved.trim().length >= 8) ? saved.trim() : DEFAULT_SYSTEM_PASSWORD;
}

module.exports = { SystemConfig, getSystemDefaultPassword, DEFAULT_SYSTEM_PASSWORD };
