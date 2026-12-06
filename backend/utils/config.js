const path = require('path');
const dotenv = require('dotenv');
const { z } = require('zod');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  TRUST_PROXY: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  CORS_ORIGIN: z
    .string()
    .min(1)
    .default('http://localhost:5173')
    .refine((val) => val.trim() !== '*', {
      message: 'CORS_ORIGIN must be an explicit origin and cannot be wildcard *'
    }),

  DB_HOST: z.string().min(1).default('127.0.0.1'),
  DB_PORT: z.coerce.number().int().min(1).max(65535).default(3306),
  DB_NAME: z.string().min(1).default('user_lifecycle_orchestrator'),
  DB_USER: z.string().min(1).default('ulo_app'),
  DB_PASSWORD: z.string().default(''),
  DB_ADMIN_USER: z.string().min(1).default('root'),
  DB_ADMIN_PASSWORD: z.string().default(''),
  DB_POOL_LIMIT: z.coerce.number().int().min(1).max(100).default(10),

  JWT_SECRET: z.string().default('dev-insecure-fallback-change-in-production-32chars'),
  JWT_EXPIRES_IN: z.string().min(1).default('1h'),
  BCRYPT_ROUNDS: z.coerce.number().int().min(10).max(14).default(12),

  PASSWORD_MIN_LENGTH: z.coerce.number().int().min(8).max(128).default(12),
  MAX_FAILED_LOGINS: z.coerce.number().int().min(1).max(20).default(5),
  LOCKOUT_DURATION_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
  FAILED_LOGIN_ALERT_WINDOW_MINUTES: z.coerce.number().int().min(1).max(1440).default(10),
  KNOWN_IP_HISTORY_COUNT: z.coerce.number().int().min(1).max(50).default(5),
  DORMANT_ACCOUNT_DAYS: z.coerce.number().int().min(1).max(3650).default(60),
  DORMANT_JOB_CRON: z.string().min(1).default('0 * * * *'),
  ENABLE_SCHEDULED_JOBS: z
    .string()
    .optional()
    .transform((v) => v !== 'false'),

  AUTH_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(900000),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(20),

  BOOTSTRAP_ADMIN_NAME: z.string().min(2).max(120).default('Initial Super Admin'),
  BOOTSTRAP_ADMIN_EMAIL: z.string().email().optional(),
  BOOTSTRAP_ADMIN_PASSWORD: z.string().optional()
});

function loadConfig(overrides = {}) {
  const parsed = envSchema.safeParse({ ...process.env, ...overrides });
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  const cfg = parsed.data;
  if (cfg.NODE_ENV === 'production' && cfg.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters in production');
  }
  return cfg;
}

module.exports = {
  loadConfig,
  config: loadConfig()
};
