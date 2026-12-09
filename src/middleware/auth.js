import jwt from "jsonwebtoken";
import User from "../models/User.js";
import env from "../config/env.js";
import { logEvent } from "../utils/logger.js";

export async function protect(req, res, next) {
  try {
    const bearer = req.headers.authorization?.startsWith("Bearer ")
      ? req.headers.authorization.split(" ")[1]
      : null;
    const token = req.cookies?.token || bearer;

    if (!token) {
      return res.status(401).json({ message: "Authentication required. Please log in." });
    }

    const decoded = jwt.verify(token, env.jwtSecret);
    const user = await User.findById(decoded.id).select("-password");
    if (!user) {
      return res.status(401).json({ message: "User no longer exists" });
    }
    if (user.isActive === false) {
      return res.status(403).json({ message: "Account is deactivated. Contact an administrator." });
    }

    req.user = user;
    next();
  } catch (err) {
    logEvent({
      level: "warn",
      message: `Unauthorized request: ${err.message}`,
      action: "auth_token_invalid",
      endpoint: `${req.method} ${req.originalUrl}`
    });
    return res.status(401).json({ message: "Invalid or expired session" });
  }
}
