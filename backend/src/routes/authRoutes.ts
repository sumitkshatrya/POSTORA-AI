import crypto from "crypto";
import bcrypt from "bcryptjs";
import { Router, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { authenticate } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { User } from "../models/User.js";
import { recordActivity } from "../services/activityService.js";
import { AppError } from "../utils/errors.js";
import { signAuthToken } from "../utils/jwt.js";

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === "test" ? 1000 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: "AUTH_RATE_LIMIT_EXCEEDED",
      message: "Too many authentication attempts. Please wait 15 minutes and try again.",
    },
  },
});

const strongPasswordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128)
  .regex(/[A-Za-z]/, "Password must include at least one letter")
  .regex(/\d/, "Password must include at least one number");

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(160),
  password: strongPasswordSchema,
  timezone: z.string().trim().min(1).max(80).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

const updateMeSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  timezone: z.string().trim().min(1).max(80).optional(),
  onboardingCompleted: z.boolean().optional(),
  preferences: z
    .object({
      theme: z.enum(["light", "dark", "system"]).optional(),
      emailDigest: z.boolean().optional(),
      approvalNotifications: z.boolean().optional(),
    })
    .optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: strongPasswordSchema,
});

const forgotPasswordSchema = z.object({
  email: z.string().trim().email(),
});

const resetPasswordSchema = z.object({
  token: z.string().min(16),
  newPassword: strongPasswordSchema,
});

function setAuthCookie(res: Response, token: string): void {
  res.cookie("postora_token", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

router.post(
  "/register",
  authLimiter,
  validateBody(registerSchema),
  async (req: Request, res: Response, next) => {
    try {
      const { name, email, password, timezone } = req.body as z.infer<typeof registerSchema>;
      const normalizedEmail = email.toLowerCase();

      const existing = await User.findOne({ email: normalizedEmail });
      if (existing) {
        throw new AppError(409, "EMAIL_EXISTS", "An account with this email already exists");
      }

      const passwordHash = await bcrypt.hash(password, 12);
      // Always assign 'owner' for self-registered accounts (never accept client-supplied privilege roles)
      const user = await User.create({
        name,
        email: normalizedEmail,
        passwordHash,
        timezone: timezone || "UTC",
        role: "owner",
        plan: "starter",
        onboardingCompleted: false,
      });

      const token = signAuthToken({
        sub: String(user._id),
        email: user.email,
        role: user.role,
        tokenVersion: user.tokenVersion ?? 0,
      });

      setAuthCookie(res, token);

      await recordActivity({
        ownerId: user._id,
        actorId: user._id,
        entityType: "auth",
        entityId: user._id,
        action: "auth.registered",
        description: `Account created for ${user.email}`,
      });

      res.status(201).json({
        success: true,
        data: { user, token },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/login",
  authLimiter,
  validateBody(loginSchema),
  async (req: Request, res: Response, next) => {
    try {
      const { email, password } = req.body as z.infer<typeof loginSchema>;
      const normalizedEmail = email.toLowerCase();

      const user = await User.findOne({ email: normalizedEmail }).select(
        "+passwordHash +failedLoginAttempts +lockoutUntil"
      );
      if (!user) {
        throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password");
      }

      if (user.lockoutUntil && user.lockoutUntil.getTime() > Date.now()) {
        throw new AppError(
          429,
          "ACCOUNT_LOCKED",
          "Too many failed login attempts. Please wait 15 minutes before trying again."
        );
      }

      const valid = await bcrypt.compare(password, user.passwordHash);
      if (!valid) {
        const nextAttempts = (user.failedLoginAttempts || 0) + 1;
        user.failedLoginAttempts = nextAttempts;
        if (nextAttempts >= 10) {
          user.lockoutUntil = new Date(Date.now() + 15 * 60 * 1000);
        }
        await user.save();
        throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password");
      }

      user.failedLoginAttempts = 0;
      user.lockoutUntil = undefined;
      user.lastLoginAt = new Date();
      await user.save();

      const token = signAuthToken({
        sub: String(user._id),
        email: user.email,
        role: user.role,
        tokenVersion: user.tokenVersion ?? 0,
      });

      setAuthCookie(res, token);

      await recordActivity({
        ownerId: user._id,
        actorId: user._id,
        entityType: "auth",
        entityId: user._id,
        action: "auth.login",
        description: `Signed in as ${user.email}`,
      });

      res.json({
        success: true,
        data: { user: user.toJSON(), token },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post("/logout", (_req: Request, res: Response) => {
  res.clearCookie("postora_token", {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
  });
  res.json({ success: true, data: { loggedOut: true } });
});

router.get("/me", authenticate, (req: Request, res: Response) => {
  res.json({ success: true, data: { user: req.user } });
});

router.patch(
  "/me",
  authenticate,
  validateBody(updateMeSchema),
  async (req: Request, res: Response, next) => {
    try {
      const user = req.user!;
      const body = req.body as z.infer<typeof updateMeSchema>;

      if (body.name !== undefined) user.name = body.name;
      if (body.timezone !== undefined) user.timezone = body.timezone;
      if (body.onboardingCompleted !== undefined) {
        user.onboardingCompleted = body.onboardingCompleted;
      }
      if (body.preferences) {
        user.preferences = {
          ...user.preferences,
          ...body.preferences,
        };
      }

      await user.save();

      res.json({ success: true, data: { user } });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/change-password",
  authenticate,
  validateBody(changePasswordSchema),
  async (req: Request, res: Response, next) => {
    try {
      const { currentPassword, newPassword } = req.body as z.infer<typeof changePasswordSchema>;
      const user = await User.findById(req.user!._id).select("+passwordHash");
      if (!user) {
        throw new AppError(404, "USER_NOT_FOUND", "User account not found");
      }

      const matches = await bcrypt.compare(currentPassword, user.passwordHash);
      if (!matches) {
        throw new AppError(401, "INVALID_CREDENTIALS", "Current password is incorrect");
      }

      user.passwordHash = await bcrypt.hash(newPassword, 12);
      user.tokenVersion = (user.tokenVersion ?? 0) + 1;
      await user.save();

      const freshToken = signAuthToken({
        sub: String(user._id),
        email: user.email,
        role: user.role,
        tokenVersion: user.tokenVersion,
      });
      setAuthCookie(res, freshToken);

      await recordActivity({
        ownerId: user._id,
        actorId: user._id,
        entityType: "auth",
        entityId: user._id,
        action: "auth.password_changed",
        description: "Updated account password",
      });

      res.json({ success: true, data: { changed: true, token: freshToken } });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/forgot-password",
  authLimiter,
  validateBody(forgotPasswordSchema),
  async (req: Request, res: Response, next) => {
    try {
      const { email } = req.body as z.infer<typeof forgotPasswordSchema>;
      const user = await User.findOne({ email: email.toLowerCase() }).select(
        "+passwordResetTokenHash +passwordResetExpiresAt"
      );

      if (user) {
        const rawToken = crypto.randomBytes(32).toString("hex");
        user.passwordResetTokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
        user.passwordResetExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
        await user.save();
        logger.warn(
          { userId: String(user._id) },
          "Password reset token generated, but no outbound email transport is configured"
        );
      }

      res.json({
        success: true,
        data: {
          accepted: true,
          message:
            "If an account exists for that email address, password reset instructions have been queued.",
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/reset-password",
  authLimiter,
  validateBody(resetPasswordSchema),
  async (req: Request, res: Response, next) => {
    try {
      const { token, newPassword } = req.body as z.infer<typeof resetPasswordSchema>;
      const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

      const user = await User.findOne({
        passwordResetTokenHash: tokenHash,
        passwordResetExpiresAt: { $gt: new Date() },
      }).select("+passwordHash +passwordResetTokenHash +passwordResetExpiresAt");

      if (!user) {
        throw new AppError(400, "INVALID_RESET_TOKEN", "Password reset token is invalid or expired");
      }

      user.passwordHash = await bcrypt.hash(newPassword, 12);
      user.passwordResetTokenHash = undefined;
      user.passwordResetExpiresAt = undefined;
      user.failedLoginAttempts = 0;
      user.lockoutUntil = undefined;
      user.tokenVersion = (user.tokenVersion ?? 0) + 1;
      await user.save();

      res.json({ success: true, data: { reset: true } });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
