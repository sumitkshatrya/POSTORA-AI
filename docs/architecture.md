# Postora AI architecture

```mermaid
flowchart LR
  C[React content studio] --> A[Express API]
  A --> V[Auth and input validation]
  V --> M[(MongoDB)]
  V --> AI[AI content service]
  V --> AP[Approval service]
  AP --> Q[Publishing queue]
  Q --> W[BullMQ worker]
  W --> P[Publishing provider adapters]
  W --> M
```

The frontend lives in `frontend/`. The backend entry point, route modules, models and service modules are in `backend/src/`. The worker is `backend/src/worker.ts`; provider adapters are under `backend/src/services/providers/`.

## Important invariants

- Approve the exact content version before publishing. Invalidate prior approval on edits.
- Treat the publishing queue as asynchronous and retry-safe; do not mark a post published prematurely.
- Isolate users and business profiles, validate uploads, and keep social tokens out of logs.
- Use sandbox publishing providers for tests; never run integration tests with real social-account credentials.

The backend tests use an isolated MongoMemoryServer and in-memory queue settings. See README for deployment and worker configuration.
