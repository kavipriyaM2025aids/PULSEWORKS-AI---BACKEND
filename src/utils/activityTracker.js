import ActivityLog from "../models/ActivityLog.js";
import { logEvent } from "./logger.js";

/**
 * Records an important event in Winston logs, persists it to MongoDB ActivityLog,
 * and broadcasts it in real time via Socket.IO when available.
 */
export async function recordActivity({
  req,
  actorId,
  actorName,
  actorEmail,
  action,
  entityType = "system",
  entityId = null,
  targetUserId = null,
  description,
  metadata = {}
}) {
  const userId = actorId || req?.user?._id || null;
  const userLabel = actorEmail || req?.user?.email || (userId ? String(userId) : "anonymous");
  const endpoint = req ? `${req.method} ${req.originalUrl}` : "socket";

  logEvent({
    level: "info",
    message: description,
    action,
    user: userLabel,
    endpoint,
    details: metadata
  });

  try {
    const entry = await ActivityLog.create({
      actor: userId,
      actorName: actorName || req?.user?.name || "System",
      action,
      entityType,
      entityId,
      targetUser: targetUserId,
      description,
      endpoint,
      metadata
    });

    const populated = await ActivityLog.findById(entry._id)
      .populate("actor", "name email role")
      .populate("targetUser", "name email");

    const io = req?.app?.get("io");
    if (io && populated) {
      io.to("workspace").emit("activity:new", populated);
    }

    return populated;
  } catch (err) {
    logEvent({
      level: "error",
      message: `Failed to persist activity log: ${err.message}`,
      action: "activity_log_error",
      user: userLabel,
      endpoint
    });
    return null;
  }
}
