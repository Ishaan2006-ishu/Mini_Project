const toNumber = (value, fallback) => {
	const parsed = Number(value);
	return Number.isFinite(parsed) ? parsed : fallback;
};

const parseOrigins = (value) => {
	if (!value || value === '*') return '*';
	const origins = String(value)
		.split(',')
		.map((item) => item.trim())
		.filter(Boolean);
	return origins.length ? origins : '*';
};

const bounded = (value, fallback, min, max) => {
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
};

const AUTH_CONSTANTS = {
	OTP_LENGTH: bounded(process.env.OTP_LENGTH, 6, 6, 10),
	OTP_EXPIRY_SECONDS: bounded(process.env.OTP_EXPIRY_SECONDS, 600, 1, 1800),
	OTP_MAX_ATTEMPTS: bounded(process.env.OTP_MAX_ATTEMPTS, 5, 1, 10),
	BCRYPT_SALT_ROUNDS: toNumber(process.env.BCRYPT_SALT_ROUNDS, 10),
};

const APP_CONSTANTS = {
	JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
	CORS_ORIGINS: parseOrigins(process.env.CORS_ORIGIN),
	NODE_ENV: process.env.NODE_ENV || 'development',
};

module.exports = {
	AUTH_CONSTANTS,
	APP_CONSTANTS,
};
