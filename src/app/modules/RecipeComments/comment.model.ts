import { Schema, model } from "mongoose";

/**
 * A comment is its own document (social-media model): a user can comment
 * many times on a post, edit or delete their own. Votes/ratings live in
 * RecipeComments (one opinion doc per user per post).
 */
const commentSchema = new Schema(
  {
    postId: { type: String, required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    text: { type: String, required: true, trim: true, maxlength: 1000 },
    edited: { type: Boolean, default: false },
  },
  { timestamps: true }
);

commentSchema.index({ postId: 1, createdAt: -1 });

export const Comment = model("Comment", commentSchema);
