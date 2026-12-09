import mongoose from "mongoose";

const attachmentSchema = new mongoose.Schema(
  {
    filename: { type: String, required: true },
    originalName: { type: String, required: true },
    mimetype: { type: String, required: true },
    size: { type: Number, required: true },
    url: { type: String, required: true },
    storageType: { type: String, enum: ["cloudinary", "local"], default: "local" },
    publicId: { type: String, default: "" },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    uploadedAt: { type: Date, default: Date.now }
  },
  { _id: true }
);

const taskSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, minlength: 3, maxlength: 120, trim: true },
    description: { type: String, default: "", maxlength: 5000 },
    status: { type: String, enum: ["To do", "Doing", "Done"], default: "To do" },
    priority: { type: String, enum: ["Low", "Medium", "High"], default: "Medium" },
    dueDate: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    attachment: { type: String, default: "" },
    attachments: { type: [attachmentSchema], default: [] },
    aiSummary: { type: String, default: "" }
  },
  { timestamps: true }
);

export default mongoose.model("Task", taskSchema);
