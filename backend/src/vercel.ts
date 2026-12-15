import type { IncomingMessage, ServerResponse } from "http";
import { createApp } from "./app.js";
import { connectDatabase } from "./config/database.js";
import { env } from "./config/env.js";
import { ensureDemoWorkspace } from "./scripts/seed.js";

const app = createApp();

let initPromise: Promise<void> | null = null;
let demoSeeded = false;

async function ensureInitialized(): Promise<void> {
  if (initPromise) {
    return initPromise;
  }

  initPromise = (async () => {
    await connectDatabase();
    if (env.SEED_DEMO_ON_START && !demoSeeded) {
      await ensureDemoWorkspace();
      demoSeeded = true;
    }
  })();

  try {
    await initPromise;
  } catch (err) {
    initPromise = null;
    throw err;
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await ensureInitialized();
  app(req, res);
}
