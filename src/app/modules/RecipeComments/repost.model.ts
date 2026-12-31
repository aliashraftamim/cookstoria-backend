import { Schema, model } from "mongoose";

const repostSchema = new Schema(
  {
    postId: { type: String, required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);
repostSchema.index({ postId: 1, userId: 1 }, { unique: true });

export const Repost = model("Repost", repostSchema);
