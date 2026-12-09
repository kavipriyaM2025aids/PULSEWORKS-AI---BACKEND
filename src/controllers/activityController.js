import ActivityLog from "../models/ActivityLog.js";

export async function getActivityFeed(req, res, next) {
  try {
    const filter =
      req.user.role === "admin"
        ? {}
        : {
            $or: [
              { actor: req.user._id },
              { targetUser: req.user._id },
              { entityType: { $in: ["task", "upload", "ai"] } }
            ]
          };

    const logs = await ActivityLog.find(filter)
      .populate("actor", "name email role")
      .populate("targetUser", "name email")
      .sort({ createdAt: -1 })
      .limit(25);

    res.json({ activities: logs });
  } catch (err) {
    next(err);
  }
}
