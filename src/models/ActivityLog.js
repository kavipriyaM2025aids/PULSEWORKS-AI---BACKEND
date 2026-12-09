import mongoose from "mongoose";

const activityLogSchema = new mongoose.Schema(
  {
    actor: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    actorName: { type: String, default: "System" },
    action: { type: String, required: true, trim: true },
    entityType: {
      type: String,
      enum: ["auth", "task", "user", "upload", "ai", "chat", "system"],
      default: "system"
    },
    entityId: { type: mongoose.Schema.Types.ObjectId, default: null },
    targetUser: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    description: { type: String, required: true, trim: true },
    endpoint: { type: String, default: "" },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} }
  },
  { timestamps: true }
);

export default mongoose.model("ActivityLog", activityLogSchema);
