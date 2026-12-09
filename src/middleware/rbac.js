import { logEvent } from "../utils/logger.js";

/**
 * Restricts route access to users whose role is in `roles`.
 */
export function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: "Authentication required" });
    }
    if (!roles.includes(req.user.role)) {
      logEvent({
        level: "warn",
        message: `Forbidden access attempt by role=${req.user.role}`,
        action: "rbac_denied",
        user: req.user.email,
        endpoint: `${req.method} ${req.originalUrl}`
      });
      return res.status(403).json({ message: "You do not have permission to perform this action" });
    }
    next();
  };
}

/**
 * Admins can view all workspace tasks; members can view tasks they created or are assigned to.
 */
export function canAccessTask(task, user) {
  if (!task || !user) return false;
  if (user.role === "admin") return true;
  const uid = String(user._id);
  const createdById = task.createdBy?._id ? String(task.createdBy._id) : String(task.createdBy);
  const assignedToId = task.assignedTo?._id
    ? String(task.assignedTo._id)
    : task.assignedTo
      ? String(task.assignedTo)
      : null;
  return createdById === uid || assignedToId === uid;
}
