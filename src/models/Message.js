import mongoose from "mongoose";

const messageSchema = new mongoose.Schema(
  {
    channel: { type: String, enum: ["workspace", "direct"], default: "workspace" },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    content: { type: String, required: true, trim: true, maxlength: 2000 }
  },
  { timestamps: true }
);

export default mongoose.model("Message", messageSchema);
