import path from "path";
import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  CLIENT_ORIGIN: z.string().default("http://localhost:5173"),
  CORS_ALLOWLIST: z.string().default("http://localhost:5173,http://127.0.0.1:5173"),
  MONGODB_URI: z.string().default("mongodb://127.0.0.1:27017/postora_ai"),
  USE_IN_MEMORY_DB: z
    .string()
    .optional()
    .transform((v) => v === "true"),
  REDIS_URL: z.string().default("redis://127.0.0.1:6379"),
  USE_IN_MEMORY_QUEUE: z
    .string()
    .optional()
    .transform((v) => v === "true"),
  SEED_DEMO_ON_START: z
    .string()
    .optional()
    .transform((v) => v === "true"),
  JWT_SECRET: z
    .string()
    .min(16, "JWT_SECRET must be at least 16 characters")
    .default("postora-dev-secret-key-change-in-production-64chars"),
  JWT_EXPIRES_IN: z.string().default("7d"),
  TOKEN_ENCRYPTION_KEY: z.string().optional().default(""),
  PUBLIC_API_URL: z.string().optional().default(""),
  AI_PROVIDER: z.enum(["openai", "gemini"]).default("gemini"),
  OPENAI_API_KEY: z.string().optional().default(""),
  OPENAI_MODEL: z.string().default("gpt-4o-mini"),
  GEMINI_API_KEY: z.string().optional().default(""),
  GEMINI_MODEL: z.string().default("gemini-2.5-flash"),
  AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(3000).max(120000).default(25000),
  AI_MAX_RETRIES: z.coerce.number().int().min(0).max(4).default(2),
  AI_ALLOW_STRUCTURED_FALLBACK: z
    .string()
    .optional()
    .default("true")
    .transform((v) => v !== "false"),
  META_APP_ID: z.string().optional().default(""),
  META_APP_SECRET: z.string().optional().default(""),
  META_GRAPH_API_VERSION: z.string().default("v21.0"),
  META_OAUTH_REDIRECT_URI: z.string().optional().default(""),
  MOCK_PUBLISHING_FAILURE_RATE: z.coerce.number().min(0).max(1).default(0),
  MAX_UPLOAD_SIZE_MB: z.coerce.number().positive().default(8),
  UPLOAD_DIR: z.string().default("uploads"),
  CRON_SECRET: z.string().optional().default(""),
});

const DEFAULT_DEV_JWT_SECRET = "postora-dev-secret-key-change-in-production-64chars";

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment variables:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

if (
  parsed.data.NODE_ENV === "production" &&
  (parsed.data.JWT_SECRET === DEFAULT_DEV_JWT_SECRET || parsed.data.JWT_SECRET.length < 32)
) {
  console.error(
    "CRITICAL SECURITY ERROR: JWT_SECRET must be set to a unique >= 32 character secret in production."
  );
  process.exit(1);
}

export const env = {
  ...parsed.data,
  corsAllowlist: parsed.data.CORS_ALLOWLIST.split(",")
    .map((s) => s.trim())
    .filter(Boolean),
};

export function resolveUploadDir(): string {
  if (path.isAbsolute(env.UPLOAD_DIR)) {
    return env.UPLOAD_DIR;
  }
  // Vercel serverless filesystem is read-only outside /tmp
  if (process.env.VERCEL === "1") {
    return path.join("/tmp", env.UPLOAD_DIR);
  }
  return path.resolve(process.cwd(), env.UPLOAD_DIR);
}
