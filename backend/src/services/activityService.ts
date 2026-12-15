import type { Types } from "mongoose";
import { ActivityLog, type ActivityEntityType } from "../models/ActivityLog.js";
import { logger } from "../config/logger.js";

interface RecordActivityInput {
  ownerId: Types.ObjectId | string;
  businessId?: Types.ObjectId | string;
  actorId: Types.ObjectId | string;
  entityType: ActivityEntityType;
  entityId?: Types.ObjectId | string;
  action: string;
  description: string;
  metadata?: Record<string, unknown>;
}

export async function recordActivity(input: RecordActivityInput): Promise<void> {
  try {
    await ActivityLog.create(input);
  } catch (err) {
    logger.warn({ err, action: input.action }, "Failed to record activity log");
  }
}
