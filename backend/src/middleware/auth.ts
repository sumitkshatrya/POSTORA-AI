import type { NextFunction, Request, Response } from "express";
import { User, type IUser, type UserRole } from "../models/User.js";
import { AppError } from "../utils/errors.js";
import { verifyAuthToken } from "../utils/jwt.js";

declare global {
  namespace Express {
    interface Request {
      user?: IUser;
    }
  }
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.header("authorization");
    let token = "";

    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.slice(7).trim();
    } else if (req.cookies?.postora_token) {
      token = String(req.cookies.postora_token);
    }

    if (!token) {
      throw new AppError(401, "UNAUTHORIZED", "Authentication token is required");
    }

    const payload = verifyAuthToken(token);
    const user = await User.findById(payload.sub);
    if (!user) {
      throw new AppError(401, "UNAUTHORIZED", "User account no longer exists");
    }

    if (
      payload.tokenVersion !== undefined &&
      payload.tokenVersion !== (user.tokenVersion ?? 0)
    ) {
      throw new AppError(401, "TOKEN_REVOKED", "Session has been invalidated. Please sign in again.");
    }

    req.user = user;
    next();
  } catch (err) {
    if (err instanceof AppError) {
      next(err);
      return;
    }
    next(new AppError(401, "INVALID_TOKEN", "Authentication token is invalid or expired"));
  }
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, "UNAUTHORIZED", "Authentication required"));
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(
        new AppError(
          403,
          "FORBIDDEN",
          `Role '${req.user.role}' is not authorized for this operation`
        )
      );
      return;
    }
    next();
  };
}
