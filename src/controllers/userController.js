import User from "../models/User.js";
import Task from "../models/Task.js";
import Notification from "../models/Notification.js";
import { recordActivity } from "../utils/activityTracker.js";

/**
 * Admin-only: List all registered users with their task assignment statistics.
 */
export async function listUsers(req, res, next) {
  try {
    const users = await User.find().select("-password").sort({ createdAt: -1 });
    const tasks = await Task.find({ assignedTo: { $ne: null } }).select("assignedTo status");

    const countsByUser = new Map();
    for (const t of tasks) {
      const uid = String(t.assignedTo);
      if (!countsByUser.has(uid)) {
        countsByUser.set(uid, { total: 0, todo: 0, doing: 0, done: 0 });
      }
      const bucket = countsByUser.get(uid);
      bucket.total += 1;
      if (t.status === "To do") bucket.todo += 1;
      else if (t.status === "Doing") bucket.doing += 1;
      else if (t.status === "Done") bucket.done += 1;
    }

    const enriched = users.map((u) => ({
      ...u.toObject(),
      isActive: u.isActive !== false,
      taskStats: countsByUser.get(String(u._id)) || { total: 0, todo: 0, doing: 0, done: 0 }
    }));

    res.json({ users: enriched });
  } catch (err) {
    next(err);
  }
}

/**
 * Authenticated directory: Lightweight active teammate list for chat & collaboration.
 */
export async function listDirectory(_req, res, next) {
  try {
    const users = await User.find({ isActive: { $ne: false } })
      .select("_id name email role department jobTitle lastSeenAt")
      .sort({ name: 1 });
    res.json({ users });
  } catch (err) {
    next(err);
  }
}

/**
 * Admin (or self): Get individual user details and tasks assigned to them.
 */
export async function getUserById(req, res, next) {
  try {
    if (req.user.role !== "admin" && String(req.user._id) !== String(req.params.id)) {
      return res.status(403).json({ message: "Only admins can view other users' details" });
    }

    const user = await User.findById(req.params.id).select("-password");
    if (!user) return res.status(404).json({ message: "User not found" });

    const assignedTasks = await Task.find({ assignedTo: user._id })
      .populate("createdBy", "name email")
      .sort({ updatedAt: -1 });

    res.json({
      user: { ...user.toObject(), isActive: user.isActive !== false },
      assignedTasks
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Admin-only: Update a user's role or active status.
 */
export async function updateUserRoleStatus(req, res, next) {
  try {
    const { role, isActive } = req.body;
    const target = await User.findById(req.params.id).select("-password");
    if (!target) return res.status(404).json({ message: "User not found" });

    if (String(target._id) === String(req.user._id)) {
      if (isActive === false) {
        return res.status(400).json({ message: "You cannot deactivate your own admin account" });
      }
      if (role && role !== "admin") {
        return res.status(400).json({ message: "You cannot demote your own admin account" });
      }
    }

    const changes = [];
    if (role !== undefined && role !== target.role) {
      target.role = role;
      changes.push(`role -> ${role}`);
    }
    if (isActive !== undefined && isActive !== (target.isActive !== false)) {
      target.isActive = isActive;
      changes.push(`status -> ${isActive ? "active" : "deactivated"}`);
    }

    await target.save();

    if (changes.length > 0) {
      await recordActivity({
        req,
        action: "admin_user_update",
        entityType: "user",
        entityId: target._id,
        targetUserId: target._id,
        description: `${req.user.name} updated ${target.name} (${changes.join(", ")})`
      });

      const notification = await Notification.create({
        recipient: target._id,
        sender: req.user._id,
        type: "system",
        title: "Account updated",
        message: `An administrator updated your account (${changes.join(", ")})`
      });

      const io = req.app.get("io");
      if (io) {
        io.to(`user:${target._id}`).emit("notification:new", notification);
      }
    }

    res.json({
      user: { ...target.toObject(), isActive: target.isActive !== false }
    });
  } catch (err) {
    next(err);
  }
}
