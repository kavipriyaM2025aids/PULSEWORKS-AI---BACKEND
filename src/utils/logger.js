import fs from "fs";
import path from "path";
import winston from "winston";

const logsDir = path.resolve("logs");
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

const logFormat = winston.format.combine(
  winston.format.timestamp({ format: "YYYY-MM-DD HH:mm:ss" }),
  winston.format.errors({ stack: true }),
  winston.format.json()
);

const logger = winston.createLogger({
  level: process.env.NODE_ENV === "production" ? "info" : "debug",
  format: logFormat,
  defaultMeta: { service: "pulseworks-api" },
  transports: [
    new winston.transports.File({ filename: path.join(logsDir, "error.log"), level: "error" }),
    new winston.transports.File({ filename: path.join(logsDir, "combined.log") })
  ]
});

if (process.env.NODE_ENV !== "production") {
  logger.add(
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.printf(({ level, message, timestamp, action, user, endpoint }) => {
          const meta = [action, user, endpoint].filter(Boolean).join(" | ");
          return `${timestamp} [${level}]${meta ? ` (${meta})` : ""}: ${message}`;
        })
      )
    })
  );
}

export function logEvent({ level = "info", message, action, user, endpoint, details }) {
  logger.log({
    level,
    message,
    action,
    user: user ? String(user) : "anonymous",
    endpoint: endpoint || "unknown",
    ...(details ? { details } : {})
  });
}

export default logger;
