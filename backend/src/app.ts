import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { env, resolveUploadDir } from "./config/env.js";
import { logger } from "./config/logger.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { requestIdMiddleware } from "./middleware/requestId.js";
import apiV1Routes from "./routes/index.js";
import { AppError } from "./utils/errors.js";

export function createApp() {
  const app = express();

  app.set("trust proxy", 1);

  app.use(requestIdMiddleware);
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    })
  );

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || env.corsAllowlist.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new AppError(403, "CORS_FORBIDDEN", `Origin ${origin} not allowed by CORS policy`));
      },
      credentials: true,
    })
  );

  app.use(
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: env.NODE_ENV === "test" ? 10000 : 400,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        success: false,
        error: {
          code: "RATE_LIMIT_EXCEEDED",
          message: "Too many requests, please try again shortly.",
        },
      },
    })
  );

  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true, limit: "2mb" }));
  app.use(cookieParser());

  if (env.NODE_ENV !== "test") {
    app.use(
      pinoHttp({
        logger,
        genReqId: (req) => (req as express.Request).requestId || "",
      })
    );
  }

  const uploadsPath = resolveUploadDir();
  app.use(
    "/uploads",
    (_req, res, next) => {
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Content-Disposition", "inline");
      next();
    },
    express.static(uploadsPath, { maxAge: "7d", index: false })
  );

  // CSRF guard for browser cookie-only mutations when Authorization Bearer header is absent
  app.use("/api/v1", (req, _res, next) => {
    const isMutating = ["POST", "PUT", "PATCH", "DELETE"].includes(req.method);
    const hasBearer = req.header("authorization")?.startsWith("Bearer ");
    const hasCookie = Boolean(req.cookies?.postora_token);
    if (isMutating && hasCookie && !hasBearer) {
      const origin = req.header("origin");
      const hasCustomHeader = req.header("x-requested-with") === "XMLHttpRequest";
      if (origin && !env.corsAllowlist.includes(origin)) {
        next(new AppError(403, "CSRF_FORBIDDEN", "Cross-origin cookie mutation blocked"));
        return;
      }
      if (!origin && !hasCustomHeader && env.NODE_ENV === "production") {
        next(
          new AppError(
            403,
            "CSRF_HEADER_REQUIRED",
            "X-Requested-With header or Bearer token required for cookie-authenticated requests"
          )
        );
        return;
      }
    }
    next();
  });

  app.use("/api/v1", apiV1Routes);

  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      error: {
        code: "NOT_FOUND",
        message: "Endpoint not found",
      },
    });
  });

  app.use(errorHandler);

  return app;
}
