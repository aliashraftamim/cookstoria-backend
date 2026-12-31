import { Schema, model } from "mongoose";

const chatMessageSchema = new Schema(
  {
    societyId: { type: Schema.Types.ObjectId, ref: "Society", required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    text: { type: String, required: true, trim: true, maxlength: 1000 },
  },
  { timestamps: true }
);
chatMessageSchema.index({ societyId: 1, createdAt: 1 });

export const ChatMessage = model("ChatMessage", chatMessageSchema);
