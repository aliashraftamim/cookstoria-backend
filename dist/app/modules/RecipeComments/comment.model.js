"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Comment = void 0;
const mongoose_1 = require("mongoose");
/**
 * A comment is its own document (social-media model): a user can comment
 * many times on a post, edit or delete their own. Votes/ratings live in
 * RecipeComments (one opinion doc per user per post).
 */
const commentSchema = new mongoose_1.Schema({
    postId: { type: String, required: true, index: true },
    userId: { type: mongoose_1.Schema.Types.ObjectId, ref: "User", required: true },
    text: { type: String, required: true, trim: true, maxlength: 1000 },
    edited: { type: Boolean, default: false },
}, { timestamps: true });
commentSchema.index({ postId: 1, createdAt: -1 });
exports.Comment = (0, mongoose_1.model)("Comment", commentSchema);
