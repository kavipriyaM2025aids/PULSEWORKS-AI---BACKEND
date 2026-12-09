import fs from "fs";
import path from "path";
import Task from "../models/Task.js";
import { canAccessTask } from "../middleware/rbac.js";
import cloudinary, { isCloudinaryConfigured, uploadBufferToCloudinary } from "../config/cloudinary.js";
import { recordActivity } from "../utils/activityTracker.js";

const uploadsDir = path.resolve("uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

export async function uploadTaskAttachment(req, res, next) {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: "Task not found" });

    if (!canAccessTask(task, req.user)) {
      return res.status(403).json({ message: "You are not authorized to upload files to this task" });
    }

    if (!req.file) {
      return res.status(400).json({ message: "Choose a PNG, JPG, or PDF file (max 5 MB)" });
    }

    const safeOriginal = req.file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
    const filename = `${Date.now()}-${safeOriginal}`;

    let attachmentRecord;

    if (isCloudinaryConfigured()) {
      const result = await uploadBufferToCloudinary(
        req.file.buffer,
        req.file.originalname,
        req.file.mimetype
      );
      attachmentRecord = {
        filename,
        originalName: req.file.originalname,
        mimetype: req.file.mimetype,
        size: req.file.size,
        url: result.secure_url,
        storageType: "cloudinary",
        publicId: result.public_id,
        uploadedBy: req.user._id
      };
    } else {
      const localPath = path.join(uploadsDir, filename);
      fs.writeFileSync(localPath, req.file.buffer);
      attachmentRecord = {
        filename,
        originalName: req.file.originalname,
        mimetype: req.file.mimetype,
        size: req.file.size,
        url: `/uploads/${filename}`,
        storageType: "local",
        publicId: "",
        uploadedBy: req.user._id
      };
    }

    task.attachments.push(attachmentRecord);
    task.attachment = attachmentRecord.url;
    await task.save();

    const populated = await Task.findById(task._id)
      .populate("createdBy", "name email role")
      .populate("assignedTo", "name email role");

    await recordActivity({
      req,
      action: "attachment_uploaded",
      entityType: "upload",
      entityId: task._id,
      description: `${req.user.name} uploaded ${req.file.originalname} to "${task.title}"`
    });

    const io = req.app.get("io");
    if (io) {
      io.to("workspace").emit("task:updated", populated);
    }

    res.status(201).json(populated);
  } catch (err) {
    next(err);
  }
}

export async function downloadTaskAttachment(req, res, next) {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: "Task not found" });

    if (!canAccessTask(task, req.user)) {
      return res.status(403).json({ message: "You are not authorized to access this attachment" });
    }

    const attachment = task.attachments.id(req.params.attachmentId);
    if (!attachment) {
      return res.status(404).json({ message: "Attachment not found" });
    }

    if (attachment.storageType === "cloudinary" && attachment.url.startsWith("http")) {
      return res.redirect(attachment.url);
    }

    const filePath = path.join(uploadsDir, path.basename(attachment.filename));
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ message: "Attachment file not found on storage" });
    }

    res.setHeader("Content-Type", attachment.mimetype || "application/octet-stream");
    res.setHeader("Content-Disposition", `inline; filename="${attachment.originalName}"`);
    return res.sendFile(filePath);
  } catch (err) {
    next(err);
  }
}

export async function deleteTaskAttachment(req, res, next) {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: "Task not found" });

    if (!canAccessTask(task, req.user)) {
      return res.status(403).json({ message: "You are not authorized to modify attachments on this task" });
    }

    const attachment = task.attachments.id(req.params.attachmentId);
    if (!attachment) return res.status(404).json({ message: "Attachment not found" });

    if (attachment.storageType === "cloudinary" && attachment.publicId && isCloudinaryConfigured()) {
      await cloudinary.uploader.destroy(attachment.publicId, {
        resource_type: attachment.mimetype === "application/pdf" ? "raw" : "image"
      }).catch(() => {});
    } else if (attachment.storageType === "local" && attachment.filename) {
      const localPath = path.join(uploadsDir, path.basename(attachment.filename));
      if (fs.existsSync(localPath)) fs.unlinkSync(localPath);
    }

    attachment.deleteOne();
    task.attachment = task.attachments.length > 0 ? task.attachments[task.attachments.length - 1].url : "";
    await task.save();

    const populated = await Task.findById(task._id)
      .populate("createdBy", "name email role")
      .populate("assignedTo", "name email role");

    await recordActivity({
      req,
      action: "attachment_deleted",
      entityType: "upload",
      entityId: task._id,
      description: `${req.user.name} removed attachment from "${task.title}"`
    });

    const io = req.app.get("io");
    if (io) {
      io.to("workspace").emit("task:updated", populated);
    }

    res.json(populated);
  } catch (err) {
    next(err);
  }
}
