import multer from "multer";
import { logEvent } from "../utils/logger.js";

export function notFoundHandler(req, res) {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
}

export function errorHandler(err, req, res, _next) {
  let status = err.status || err.statusCode || 500;
  let message = err.message || "Internal server error";

  if (err instanceof multer.MulterError) {
    status = 400;
    if (err.code === "LIMIT_FILE_SIZE") {
      message = "File is too large. Maximum allowed size is 5 MB.";
    }
  } else if (err.name === "ValidationError") {
    status = 400;
    const firstMsg = Object.values(err.errors || {})[0]?.message;
    message = firstMsg || "Database validation failed";
  } else if (err.name === "CastError") {
    status = 400;
    message = "Invalid resource identifier";
  } else if (err.code === 11000) {
    status = 409;
    message = "Duplicate value already exists";
  }

  logEvent({
    level: status >= 500 ? "error" : "warn",
    message,
    action: "api_error",
    user: req.user?.email || "anonymous",
    endpoint: `${req.method} ${req.originalUrl}`,
    details: { status, stack: status >= 500 ? err.stack : undefined }
  });

  res.status(status).json({
    message,
    ...(process.env.NODE_ENV === "development" && status >= 500 ? { stack: err.stack } : {})
  });
}
