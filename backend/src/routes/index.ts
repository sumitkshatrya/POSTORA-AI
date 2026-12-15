import { Router } from "express";
import mongoose from "mongoose";
import { env } from "../config/env.js";
import { getRedisConnection } from "../queue/publishingQueue.js";
import analyticsRoutes from "./analyticsRoutes.js";
import authRoutes from "./authRoutes.js";
import businessRoutes from "./businessRoutes.js";
import contentRoutes from "./contentRoutes.js";
import publishingRoutes from "./publishingRoutes.js";
import socialAccountRoutes from "./socialAccountRoutes.js";

const router = Router();

router.get("/health", async (_req, res) => {
  let dbHealthy = false;
  let redisHealthy: "ok" | "skipped" | "down" = "skipped";

  try {
    if (mongoose.connection.readyState === 1 && mongoose.connection.db) {
      await mongoose.connection.db.admin().ping();
      dbHealthy = true;
    }
  } catch {
    dbHealthy = false;
  }

  if (!env.USE_IN_MEMORY_QUEUE && env.NODE_ENV !== "test") {
    try {
      const redis = getRedisConnection();
      const pong = await Promise.race([
        redis.ping(),
        new Promise<string>((_, reject) =>
          setTimeout(() => reject(new Error("Redis ping timeout")), 1500)
        ),
      ]);
      redisHealthy = pong === "PONG" ? "ok" : "down";
    } catch {
      redisHealthy = "down";
    }
  }

  const healthy = dbHealthy && redisHealthy !== "down";
  res.status(healthy ? 200 : 503).json({
    success: healthy,
    data: {
      service: "postora-api",
      status: healthy ? "ok" : "degraded",
      checks: {
        database: dbHealthy ? "up" : "down",
        redis: redisHealthy,
      },
      timestamp: new Date().toISOString(),
    },
  });
});

router.use("/auth", authRoutes);
router.use("/business", businessRoutes);
router.use("/publishing", publishingRoutes);
router.use("/social-accounts", socialAccountRoutes);
router.use("/analytics", analyticsRoutes);
router.use("/", contentRoutes);

export default router;
