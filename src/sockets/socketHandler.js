import jwt from "jsonwebtoken";
import env from "../config/env.js";
import User from "../models/User.js";
import Message from "../models/Message.js";
import Notification from "../models/Notification.js";
import { logEvent } from "../utils/logger.js";

const onlineUsers = new Map(); // userId -> Set<socketId>

function parseCookies(cookieHeader = "") {
  const result = {};
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    result[key] = val;
  }
  return result;
}

export function getOnlineUserIds() {
  return Array.from(onlineUsers.keys());
}

export function registerSocketHandlers(io) {
  // Authenticate every socket connection via JWT (HttpOnly cookie or auth token)
  io.use(async (socket, next) => {
    try {
      const cookies = parseCookies(socket.handshake.headers?.cookie || "");
      const token = cookies.token || socket.handshake.auth?.token;
      if (!token) {
        return next(new Error("Authentication required"));
      }

      const decoded = jwt.verify(token, env.jwtSecret);
      const user = await User.findById(decoded.id).select("-password");
      if (!user || user.isActive === false) {
        return next(new Error("Unauthorized or inactive user"));
      }

      socket.user = user;
      return next();
    } catch (err) {
      logEvent({
        level: "warn",
        message: `Socket authentication failed: ${err.message}`,
        action: "socket_auth_failed",
        endpoint: "socket.io"
      });
      return next(new Error("Invalid or expired session"));
    }
  });

  io.on("connection", (socket) => {
    const userId = String(socket.user._id);

    if (!onlineUsers.has(userId)) {
      onlineUsers.set(userId, new Set());
    }
    onlineUsers.get(userId).add(socket.id);

    socket.join("workspace");
    socket.join(`user:${userId}`);

    io.to("workspace").emit("users:online", getOnlineUserIds());

    logEvent({
      level: "info",
      message: `${socket.user.name} connected via Socket.IO`,
      action: "socket_connected",
      user: socket.user.email,
      endpoint: "socket.io"
    });

    socket.on("chat:send", async (payload, callback) => {
      try {
        const content = String(payload?.content || "").trim();
        const recipientId = payload?.recipientId || null;
        const channel = recipientId ? "direct" : "workspace";

        if (!content || content.length > 2000) {
          return callback?.({ ok: false, message: "Message must be 1-2000 characters" });
        }

        if (channel === "direct") {
          const recipient = await User.findById(recipientId);
          if (!recipient || recipient.isActive === false) {
            return callback?.({ ok: false, message: "Recipient not available" });
          }
        }

        const created = await Message.create({
          channel,
          sender: socket.user._id,
          recipient: recipientId,
          content
        });

        const populated = await Message.findById(created._id)
          .populate("sender", "name email role")
          .populate("recipient", "name email role");

        if (channel === "direct" && recipientId) {
          io.to(`user:${recipientId}`).emit("chat:message", populated);
          io.to(`user:${userId}`).emit("chat:message", populated);

          if (String(recipientId) !== userId) {
            const notif = await Notification.create({
              recipient: recipientId,
              sender: socket.user._id,
              type: "message",
              title: `New message from ${socket.user.name}`,
              message: content.slice(0, 120)
            });
            io.to(`user:${recipientId}`).emit("notification:new", notif);
          }
        } else {
          io.to("workspace").emit("chat:message", populated);
        }

        callback?.({ ok: true, message: populated });
      } catch (err) {
        callback?.({ ok: false, message: err.message || "Failed to send message" });
      }
    });

    socket.on("chat:typing", ({ recipientId, isTyping }) => {
      if (recipientId) {
        io.to(`user:${recipientId}`).emit("chat:typing", {
          userId,
          name: socket.user.name,
          isTyping: Boolean(isTyping)
        });
      } else {
        socket.to("workspace").emit("chat:typing", {
          userId,
          name: socket.user.name,
          isTyping: Boolean(isTyping)
        });
      }
    });

    socket.on("disconnect", async () => {
      const sockets = onlineUsers.get(userId);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          onlineUsers.delete(userId);
          await User.findByIdAndUpdate(userId, { lastSeenAt: new Date() }).catch(() => {});
        }
      }
      io.to("workspace").emit("users:online", getOnlineUserIds());
    });
  });
}
