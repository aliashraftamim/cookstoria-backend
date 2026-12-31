"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Repost = void 0;
const mongoose_1 = require("mongoose");
const repostSchema = new mongoose_1.Schema({
    postId: { type: String, required: true, index: true },
    userId: { type: mongoose_1.Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true });
repostSchema.index({ postId: 1, userId: 1 }, { unique: true });
exports.Repost = (0, mongoose_1.model)("Repost", repostSchema);
