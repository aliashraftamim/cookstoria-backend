import { Schema, model } from "mongoose";

const dmSchema = new Schema(
  {
    participants: [{ type: Schema.Types.ObjectId, ref: "User", required: true }],
    sender: { type: Schema.Types.ObjectId, ref: "User", required: true },
    text: { type: String, required: true, trim: true, maxlength: 1000 },
    readBy: [{ type: Schema.Types.ObjectId, ref: "User" }],
  },
  { timestamps: true }
);
dmSchema.index({ participants: 1, createdAt: -1 });

export const DirectMessage = model("DirectMessage", dmSchema);
