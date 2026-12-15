# Postora AI — The Creative Command Center

**Tagline:** Create. Approve. Schedule. Publish.

Postora AI is a full-stack AI-powered social media content creation, governance approval, timezone-aware scheduling, and automated publishing platform.

---

## Architecture Overview

- **Frontend (`frontend/`)**: React 18, TypeScript, Vite, Tailwind CSS, customized Radix/shadcn UI primitives, React Router, TanStack Query, React Hook Form + Zod, Recharts, Lucide React, Framer Motion.
- **Backend (`backend/`)**: Node.js, Express, TypeScript, Mongoose (MongoDB Atlas / local MongoDB), JWT + bcryptjs authentication, AES-256-GCM token encryption, Helmet, CORS allowlist, rate limiting, Zod validation, Pino structured logging with request IDs.
- **Background Queue & Worker (`backend/src/worker.ts`)**: Redis + BullMQ (`ioredis`) with exponential backoff retries, idempotency keys, duplicate-job protection, and a dedicated worker process.
- **AI Content Studio (`backend/src/services/aiService.ts`)**: Configurable `gemini` (`gemini-2.5-flash`) or `openai` (`gpt-4o-mini`) provider with strict Zod JSON schema validation, Business Profile grounding, and deterministic factual-claim auditing (`auditGeneratedClaims` and `auditPostContentClaims`). Falls back to a grounded local synthesizer (`grounded-studio-synthesizer`) when `AI_ALLOW_STRUCTURED_FALLBACK=true` and either no API key is configured or the upstream provider request fails.
- **Publishing Providers (`backend/src/services/providers/`)**: `FacebookPublisher`, `InstagramPublisher`, and `SandboxSocialPublisher` supporting the official Meta Graph API when OAuth tokens + `META_APP_ID`/`META_APP_SECRET` are configured, or clearly labelled `mock_sandbox` adapters otherwise (including LinkedIn and X sandbox channels).

---

## Quick Start (Docker Compose)

```bash
docker compose up --build
```

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:4000/api/v1/health`

To seed the clearly marked demo workspace (`Vespera Atelier (Demo Brand)`):

```bash
docker compose exec api node dist/scripts/seed.js
```

---

## Local Development (Without Docker)

1. Copy `.env.example` files:
   - `backend/.env.example` -> `backend/.env`
   - `frontend/.env.example` -> `frontend/.env`
2. Install dependencies:
   ```bash
   npm --prefix backend install
   npm --prefix frontend install
   ```
3. Configure `MONGODB_URI` and `REDIS_URL` in `backend/.env` (or for quick local evaluation without local Mongo/Redis daemons, set `USE_IN_MEMORY_DB=true`, `USE_IN_MEMORY_QUEUE=true`, and `SEED_DEMO_ON_START=true`).
4. Seed the demo account when using persistent MongoDB (optional if `SEED_DEMO_ON_START=true`):
   ```bash
   npm run seed
   ```
5. Start services in separate terminals:
   ```bash
   npm run dev:backend
   npm run dev:worker   # when USE_IN_MEMORY_QUEUE=false
   npm run dev:frontend
   ```

---

## Demo Account

- **Email:** `demo@postora.ai`
- **Password:** `PostoraDemo2026!`
- **Workspace:** `Vespera Atelier (Demo Brand)` (records are flagged `isDemo: true` and use `mock_sandbox` publishing adapters).

---

## Automated Tests & Scripts

```bash
npm run test:backend
npm run test:frontend
npm run lint
npm run build:backend
npm run build:frontend
```

---

## Versioned REST API (`/api/v1`)

| Group | Method & Path | Purpose |
| --- | --- | --- |
| Health | `GET /health` | Service, MongoDB, and Redis readiness check |
| Auth | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `PATCH /auth/me`, `POST /auth/change-password`, `POST /auth/forgot-password`, `POST /auth/reset-password` | JWT auth, cookie/Bearer sessions, profile & password management |
| Brand | `GET /business`, `POST /business`, `GET /business/:id`, `PATCH /business/:id`, `DELETE /business/:id` | Multi-brand workspace CRUD & cascade cleanup |
| AI Studio | `POST /content/generate` | Grounded structured content generation & claim auditing |
| Media | `POST /media/upload`, `GET /media`, `DELETE /media/:id` | Magic-byte verified image uploads (PNG, JPG, WebP, GIF) & media library |
| Posts | `GET /posts`, `POST /posts`, `GET /posts/:id`, `PATCH /posts/:id`, `DELETE /posts/:id`, `POST /posts/:id/duplicate`, `POST /posts/:id/versions/:version/restore` | Post CRUD, version history/restore, approval-invalidation guard |
| Approvals | `POST /posts/:id/submit`, `POST /posts/:id/approve`, `POST /posts/:id/reject` | Role-checked governance & audit trail |
| Scheduling | `POST /posts/:id/schedule`, `POST /posts/:id/publish-now`, `POST /posts/:id/cancel` | Approved-only BullMQ scheduling & cancellation |
| Publishing | `GET /publishing/history`, `GET /publishing/jobs/:id`, `POST /publishing/jobs/:id/retry`, `GET\|POST /publishing/cron` | Job diagnostics, published snapshots, retry control & cron dispatch |
| Channels | `GET /social-accounts`, `POST /social-accounts/connect`, `PATCH /social-accounts/:id/disconnect`, `DELETE /social-accounts/:id`, `GET /social-accounts/oauth/meta/url`, `GET /social-accounts/oauth/meta/callback` | Encrypted Meta OAuth & Sandbox channel management |
| Analytics | `GET /analytics/overview` | Real MongoDB aggregation metrics (`?businessId=...&days=7\|30\|90`) |

---

## Cloud Deployment Guide (Vercel)

Create **two separate Vercel projects** from this repository:

1. **Backend Project (`backend/`)**:
   - Set **Root Directory** to `backend` (uses `backend/vercel.json`, `backend/api/index.ts`, and `backend/src/vercel.ts`).
   - Provision **MongoDB Atlas** and set `MONGODB_URI`.
   - Set required env vars:
     - `NODE_ENV=production`
     - `JWT_SECRET` (unique secret, `>= 32` characters)
     - `TOKEN_ENCRYPTION_KEY` (separate `>= 32` character secret)
     - `USE_IN_MEMORY_QUEUE=true` (executes `publish-now` and `retry` inline in serverless mode without requiring a long-running worker)
     - `CRON_SECRET` (used by `backend/vercel.json` cron on `/api/v1/publishing/cron` to process scheduled posts; Vercel Hobby defaults to daily `"0 0 * * *"`, Pro supports `"* * * * *"`)
     - `CLIENT_ORIGIN` and `CORS_ALLOWLIST` set to your Vercel frontend URL (`https://<your-frontend>.vercel.app`)
     - `PUBLIC_API_URL` set to your Vercel backend URL (`https://<your-backend>.vercel.app`)
   - Optional env vars: `SEED_DEMO_ON_START=true`, `AI_PROVIDER` + `GEMINI_API_KEY` / `OPENAI_API_KEY`, `META_APP_ID` + `META_APP_SECRET`.
   - *Serverless storage note*: Uploaded files under `UPLOAD_DIR` automatically write to `/tmp/uploads` on Vercel (`VERCEL=1`), which is ephemeral across cold starts. Use external HTTPS media URLs or object storage for persistent production assets.
2. **Frontend Project (`frontend/`)**:
   - Set **Root Directory** to `frontend` (uses `frontend/vercel.json` for SPA rewrites).
   - Set `VITE_API_BASE_URL=https://<your-backend>.vercel.app/api/v1` (and optionally `VITE_APP_NAME=Postora AI`).
