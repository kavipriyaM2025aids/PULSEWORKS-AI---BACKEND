import fs from "fs";
import path from "path";
import Task from "../models/Task.js";
import User from "../models/User.js";
import Notification from "../models/Notification.js";
import { canAccessTask } from "../middleware/rbac.js";
import { escapeRegex, normalizeStatus } from "../utils/validators.js";
import { recordActivity } from "../utils/activityTracker.js";

const PRIORITY_RANK = { High: 3, Medium: 2, Low: 1 };

function buildScopeFilter(user) {
  if (user.role === "admin") return {};
  return { $or: [{ createdBy: user._id }, { assignedTo: user._id }] };
}

function populateTaskQuery(query) {
  return query
    .populate("createdBy", "name email role")
    .populate("assignedTo", "name email role");
}

async function createAndEmitNotification({ req, recipientId, type, title, message, taskId }) {
  if (!recipientId || String(recipientId) === String(req.user._id)) return null;
  const notification = await Notification.create({
    recipient: recipientId,
    sender: req.user._id,
    type,
    title,
    message,
    task: taskId || null
  });
  const io = req.app.get("io");
  if (io) {
    io.to(`user:${recipientId}`).emit("notification:new", notification);
  }
  return notification;
}

export async function listTasks(req, res, next) {
  try {
    const { status, priority, search, sortBy = "updatedAt", order = "desc", assignedTo } = req.query;
    const scope = buildScopeFilter(req.user);

    // Compute counts across all tasks authorized for this user
    const allAuthorized = await Task.find(scope).select("status");
    const stats = {
      total: allAuthorized.length,
      todo: allAuthorized.filter((t) => t.status === "To do").length,
      doing: allAuthorized.filter((t) => t.status === "Doing").length,
      done: allAuthorized.filter((t) => t.status === "Done").length
    };

    const conditions = [];
    if (Object.keys(scope).length > 0) conditions.push(scope);

    if (status && status !== "All") {
      conditions.push({ status: normalizeStatus(status) });
    }
    if (priority && priority !== "All") {
      conditions.push({ priority });
    }
    if (assignedTo) {
      if (req.user.role === "admin" || String(assignedTo) === String(req.user._id)) {
        conditions.push({ assignedTo });
      }
    }
    if (search && String(search).trim()) {
      const safeRegex = new RegExp(escapeRegex(String(search).trim()), "i");
      conditions.push({ $or: [{ title: safeRegex }, { description: safeRegex }] });
    }

    const filter = conditions.length > 1 ? { $and: conditions } : conditions[0] || {};
    let tasks = await populateTaskQuery(Task.find(filter)).sort({ updatedAt: -1 });

    const dir = order === "asc" ? 1 : -1;
    if (sortBy === "priority") {
      tasks = tasks.sort((a, b) => (PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]) * dir);
    } else if (sortBy === "dueDate") {
      tasks = tasks.sort((a, b) => {
        if (!a.dueDate && !b.dueDate) return 0;
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return (new Date(a.dueDate) - new Date(b.dueDate)) * dir;
      });
    } else if (sortBy === "createdAt") {
      tasks = tasks.sort((a, b) => (new Date(a.createdAt) - new Date(b.createdAt)) * dir);
    }

    res.json({ tasks, stats });
  } catch (err) {
    next(err);
  }
}

export async function listAssignedTasks(req, res, next) {
  try {
    const targetUserId =
      req.user.role === "admin" && req.query.userId ? req.query.userId : req.user._id;
    const tasks = await populateTaskQuery(Task.find({ assignedTo: targetUserId })).sort({
      updatedAt: -1
    });
    res.json({ tasks });
  } catch (err) {
    next(err);
  }
}

export async function createTask(req, res, next) {
  try {
    const payload = { ...req.body, createdBy: req.user._id };

    if (payload.assignedTo) {
      if (req.user.role !== "admin" && String(payload.assignedTo) !== String(req.user._id)) {
        return res.status(403).json({ message: "Only admins can assign tasks to other members" });
      }
      const assignee = await User.findById(payload.assignedTo);
      if (!assignee || assignee.isActive === false) {
        return res.status(400).json({ message: "Selected assignee is invalid or inactive" });
      }
    }

    const created = await Task.create(payload);
    const task = await populateTaskQuery(Task.findById(created._id));

    await recordActivity({
      req,
      action: "task_created",
      entityType: "task",
      entityId: task._id,
      targetUserId: task.assignedTo?._id || null,
      description: `${req.user.name} created task "${task.title}"`
    });

    if (task.assignedTo) {
      await createAndEmitNotification({
        req,
        recipientId: task.assignedTo._id,
        type: "task_assigned",
        title: "New task assigned",
        message: `${req.user.name} assigned "${task.title}" to you`,
        taskId: task._id
      });
    }

    const io = req.app.get("io");
    if (io) {
      io.to("workspace").emit("task:created", task);
    }

    res.status(201).json(task);
  } catch (err) {
    next(err);
  }
}

export async function getTaskById(req, res, next) {
  try {
    const task = await populateTaskQuery(Task.findById(req.params.id));
    if (!task) return res.status(404).json({ message: "Task not found" });

    if (!canAccessTask(task, req.user)) {
      return res.status(403).json({ message: "You are not authorized to view this task" });
    }

    res.json(task);
  } catch (err) {
    next(err);
  }
}

export async function updateTask(req, res, next) {
  try {
    const existing = await Task.findById(req.params.id);
    if (!existing) return res.status(404).json({ message: "Task not found" });

    if (!canAccessTask(existing, req.user)) {
      return res.status(403).json({ message: "You are not authorized to update this task" });
    }

    const updates = { ...req.body };

    if (updates.assignedTo !== undefined) {
      const currentAssignee = existing.assignedTo ? String(existing.assignedTo) : null;
      const nextAssignee = updates.assignedTo ? String(updates.assignedTo) : null;
      if (currentAssignee !== nextAssignee) {
        if (req.user.role !== "admin") {
          return res.status(403).json({ message: "Only admins can assign or reassign tasks" });
        }
        if (nextAssignee) {
          const assignee = await User.findById(nextAssignee);
          if (!assignee || assignee.isActive === false) {
            return res.status(400).json({ message: "Selected assignee is invalid or inactive" });
          }
        }
      }
    }

    const previousStatus = existing.status;
    const previousAssignee = existing.assignedTo ? String(existing.assignedTo) : null;

    Object.assign(existing, updates);
    await existing.save();

    const task = await populateTaskQuery(Task.findById(existing._id));

    await recordActivity({
      req,
      action: "task_updated",
      entityType: "task",
      entityId: task._id,
      targetUserId: task.assignedTo?._id || null,
      description: `${req.user.name} updated "${task.title}"${previousStatus !== task.status ? ` (${previousStatus} -> ${task.status})` : ""}`
    });

    const nextAssignee = task.assignedTo ? String(task.assignedTo._id) : null;
    if (nextAssignee && nextAssignee !== previousAssignee) {
      await createAndEmitNotification({
        req,
        recipientId: nextAssignee,
        type: "task_assigned",
        title: "Task assigned to you",
        message: `${req.user.name} assigned "${task.title}" to you`,
        taskId: task._id
      });
    } else if (previousStatus !== task.status) {
      const notifyTarget =
        String(task.createdBy._id) !== String(req.user._id)
          ? task.createdBy._id
          : task.assignedTo?._id;
      if (notifyTarget) {
        await createAndEmitNotification({
          req,
          recipientId: notifyTarget,
          type: "task_updated",
          title: "Task status updated",
          message: `${req.user.name} moved "${task.title}" to ${task.status}`,
          taskId: task._id
        });
      }
    }

    const io = req.app.get("io");
    if (io) {
      io.to("workspace").emit("task:updated", task);
    }

    res.json(task);
  } catch (err) {
    next(err);
  }
}

export async function assignTask(req, res, next) {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: "Task not found" });

    const { assignedTo } = req.body;
    let assigneeUser = null;
    if (assignedTo) {
      assigneeUser = await User.findById(assignedTo);
      if (!assigneeUser || assigneeUser.isActive === false) {
        return res.status(400).json({ message: "Selected assignee is invalid or inactive" });
      }
    }

    task.assignedTo = assignedTo || null;
    await task.save();

    const populated = await populateTaskQuery(Task.findById(task._id));

    await recordActivity({
      req,
      action: "task_assigned",
      entityType: "task",
      entityId: populated._id,
      targetUserId: assigneeUser?._id || null,
      description: assigneeUser
        ? `${req.user.name} assigned "${populated.title}" to ${assigneeUser.name}`
        : `${req.user.name} unassigned "${populated.title}"`
    });

    if (assigneeUser) {
      await createAndEmitNotification({
        req,
        recipientId: assigneeUser._id,
        type: "task_assigned",
        title: "Task assigned to you",
        message: `${req.user.name} assigned "${populated.title}" to you`,
        taskId: populated._id
      });
    }

    const io = req.app.get("io");
    if (io) {
      io.to("workspace").emit("task:updated", populated);
    }

    res.json(populated);
  } catch (err) {
    next(err);
  }
}

export async function deleteTask(req, res, next) {
  try {
    const task = await Task.findByIdAndDelete(req.params.id);
    if (!task) return res.status(404).json({ message: "Task not found" });

    // Clean up local uploaded files if present
    for (const att of task.attachments || []) {
      if (att.storageType === "local" && att.filename) {
        const filePath = path.resolve("uploads", att.filename);
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      }
    }

    await recordActivity({
      req,
      action: "task_deleted",
      entityType: "task",
      entityId: task._id,
      description: `${req.user.name} deleted task "${task.title}"`
    });

    const io = req.app.get("io");
    if (io) {
      io.to("workspace").emit("task:deleted", { id: String(task._id) });
    }

    res.json({ message: "Task deleted" });
  } catch (err) {
    next(err);
  }
}
