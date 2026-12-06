import 'dotenv/config'
import { z } from 'zod'

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(8787),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  MOCK_MODE: z.enum(['true', 'false']).default('true').transform((value) => value === 'true'),
  REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(25_000),
  ANALYSIS_JOB_TTL_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  ANALYSIS_JOB_TIMEOUT_MS: z.coerce.number().int().positive().default(10 * 60 * 1000),
  ANALYSIS_JOB_MAX_COUNT: z.coerce.number().int().positive().default(100),
  ANALYSIS_JOB_SWEEP_INTERVAL_MS: z.coerce.number().int().positive().default(60_000),
  ANALYSIS_JOB_STORE_PATH: z.string().trim().min(1).default('./.runtime/analysis-jobs.json'),
  SOURCE_LOOKBACK_YEARS: z.coerce.number().int().positive().default(2),
  ZHIHU_REQUEST_DELAY_MS: z.coerce.number().int().nonnegative().default(750),
  ZHIHU_API_BASE: z.string().url().default('https://developer.zhihu.com'),
  ZHIHU_ACCESS_SECRET: z.string().trim().optional(),
  ZHIHU_OAUTH_BASE: z.string().url().default('https://openapi.zhihu.com'),
  ZHIHU_OAUTH_APP_ID: z.string().trim().optional(),
  ZHIHU_OAUTH_APP_KEY: z.string().trim().optional(),
  ZHIHU_OAUTH_REDIRECT_URI: z.string().url().optional(),
  ZHIHU_OAUTH_SUCCESS_REDIRECT_URI: z.string().url().optional(),
  ZHIHU_OAUTH_SESSION_TTL_MS: z.coerce.number().int().positive().default(7 * 24 * 60 * 60 * 1000),
  ZHIHU_OAUTH_SESSION_STORE_PATH: z.string().trim().min(1).default('./.runtime/oauth-sessions.json'),
  ZHIHU_OAUTH_STATE_TTL_MS: z.coerce.number().int().positive().default(10 * 60 * 1000),
  ZHIHU_OAUTH_COOKIE_NAME: z.string().trim().min(1).default('zhihu_session'),
  ZHIHU_OAUTH_COOKIE_SECURE: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  RECOMMENDATION_CACHE_TTL_MS: z.coerce.number().int().positive().default(10 * 60 * 1000),
  RECOMMENDATION_STALE_TTL_MS: z.coerce.number().int().positive().default(6 * 60 * 60 * 1000),
  AI_MODEL: z.string().default('zhida-fast-1p5'),
})

export const env = EnvSchema.parse(process.env)
