const path = require('node:path');
const { IANAZone } = require('luxon');

require('dotenv').config({ path: path.resolve(__dirname, '../../.env'), quiet: true });

function readPositiveNumber(name, defaultValue) {
  const rawValue = process.env[name];
  if (rawValue === undefined || rawValue.trim() === '') return defaultValue;

  const value = Number(rawValue);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`Environment variable ${name} must be a positive number`);
  }
  return value;
}

function readTimezone(name, defaultValue) {
  const timezone = process.env[name] || defaultValue;
  if (!IANAZone.isValidZone(timezone)) {
    throw new Error(`Environment variable ${name} must be a valid IANA timezone`);
  }
  return timezone;
}

if (!process.env.MONGODB_URI) {
  throw new Error('MONGODB_URI is not set. Copy .env.example to .env and update it.');
}

module.exports = {
  port: readPositiveNumber('PORT', 3000),
  mongodbUri: process.env.MONGODB_URI,
  maxUploadSizeBytes: readPositiveNumber('MAX_UPLOAD_SIZE_MB', 10) * 1024 * 1024,
  importTimeoutMs: readPositiveNumber('IMPORT_TIMEOUT_MS', 120000),
  defaultTimezone: readTimezone('DEFAULT_TIMEZONE', 'Asia/Kolkata'),
  cpu: {
    thresholdPercent: readPositiveNumber('CPU_THRESHOLD_PERCENT', 70),
    sampleIntervalMs: readPositiveNumber('CPU_SAMPLE_INTERVAL_MS', 5000),
    consecutiveSamples: readPositiveNumber('CPU_CONSECUTIVE_SAMPLES', 3),
    warmupMs: readPositiveNumber('CPU_WARMUP_MS', 15000),
  },
  // PM2 sets pm_id on every process it manages.
  isManagedByPm2: process.env.pm_id !== undefined,
};
