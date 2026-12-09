import Message from "../models/Message.js";
import Notification from "../models/Notification.js";
import User from "../models/User.js";

export async function getMessages(req, res, next) {
  try {
    const { recipientId } = req.query;
    let filter;

    if (recipientId) {
      filter = {
        channel: "direct",
        $or: [
          { sender: req.user._id, recipient: recipientId },
          { sender: recipientId, recipient: req.user._id }
        ]
      };
    } else {
      filter = { channel: "workspace" };
    }

    const messages = await Message.find(filter)
      .populate("sender", "name email role")
      .populate("recipient", "name email role")
      .sort({ createdAt: 1 })
      .limit(100);

    res.json({ messages });
  } catch (err) {
    next(err);
  }
}

export async function sendMessage(req, res, next) {
  try {
    const { channel = "workspace", recipientId = null, content } = req.body;

    if (channel === "direct") {
      if (!recipientId) {
        return res.status(400).json({ message: "Recipient is required for direct messages" });
      }
      const recipient = await User.findById(recipientId);
      if (!recipient || recipient.isActive === false) {
        return res.status(404).json({ message: "Recipient user not found or inactive" });
      }
    }

    const created = await Message.create({
      channel: recipientId ? "direct" : channel,
      sender: req.user._id,
      recipient: recipientId || null,
      content
    });

    const message = await Message.findById(created._id)
      .populate("sender", "name email role")
      .populate("recipient", "name email role");

    const io = req.app.get("io");
    if (io) {
      if (message.channel === "direct" && message.recipient) {
        io.to(`user:${message.recipient._id}`).emit("chat:message", message);
        io.to(`user:${req.user._id}`).emit("chat:message", message);

        if (String(message.recipient._id) !== String(req.user._id)) {
          const notif = await Notification.create({
            recipient: message.recipient._id,
            sender: req.user._id,
            type: "message",
            title: `New message from ${req.user.name}`,
            message: content.slice(0, 120)
          });
          io.to(`user:${message.recipient._id}`).emit("notification:new", notif);
        }
      } else {
        io.to("workspace").emit("chat:message", message);
      }
    }

    res.status(201).json({ message });
  } catch (err) {
    next(err);
  }
}
