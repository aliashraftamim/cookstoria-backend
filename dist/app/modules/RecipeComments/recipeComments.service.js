"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.userOpinionsServices = void 0;
/* eslint-disable @typescript-eslint/no-explicit-any */
const http_status_1 = __importDefault(require("http-status"));
const appError_1 = __importDefault(require("../../error/appError"));
const recipe_model_1 = require("../Recipe/recipe.model");
const user_model_1 = require("../User/user.model");
const comment_model_1 = require("./comment.model");
const repost_model_1 = require("./repost.model");
const recipeComments_modal_1 = require("./recipeComments.modal");
/**
 * One "opinion" document per (post, user) holding that user's vote,
 * comment and rating. All writes are field-scoped upserts so voting
 * never clobbers a comment and commenting never clobbers a vote.
 * Vote counts are always recomputed from the opinion documents and
 * mirrored onto the recipe, so counters can never drift.
 */
const assertPostAndUser = (postId, userId) => __awaiter(void 0, void 0, void 0, function* () {
    if (!postId || !userId) {
        throw new appError_1.default(http_status_1.default.BAD_REQUEST, "postId and userId are required");
    }
    const [post, user] = yield Promise.all([
        recipe_model_1.Recipe.findById(postId).select("_id"),
        user_model_1.User.isUserExistById(userId),
    ]);
    if (!post)
        throw new appError_1.default(http_status_1.default.NOT_FOUND, "Post does not exist!!");
    if (!user)
        throw new appError_1.default(http_status_1.default.UNAUTHORIZED, "User does not exist!!");
});
const recountAndSyncRecipe = (postId_1, ...args_1) => __awaiter(void 0, [postId_1, ...args_1], void 0, function* (postId, sync = true) {
    var _a, _b, _c;
    const [agg] = yield recipeComments_modal_1.RecipeComments.aggregate([
        { $match: { postId } },
        {
            $group: {
                _id: null,
                upVotes: { $sum: "$upVote" },
                downVotes: { $sum: "$downVote" },
                ratingTotal: { $sum: "$rate" },
                ratingsCount: { $sum: { $cond: [{ $gt: ["$rate", 0] }, 1, 0] } },
            },
        },
    ]);
    const counts = {
        upVotes: (_a = agg === null || agg === void 0 ? void 0 : agg.upVotes) !== null && _a !== void 0 ? _a : 0,
        downVotes: (_b = agg === null || agg === void 0 ? void 0 : agg.downVotes) !== null && _b !== void 0 ? _b : 0,
        averageRating: (agg === null || agg === void 0 ? void 0 : agg.ratingsCount)
            ? Number((agg.ratingTotal / agg.ratingsCount).toFixed(1))
            : 0,
        ratingsCount: (_c = agg === null || agg === void 0 ? void 0 : agg.ratingsCount) !== null && _c !== void 0 ? _c : 0,
    };
    if (sync) {
        yield recipe_model_1.Recipe.findByIdAndUpdate(postId, {
            upVote: counts.upVotes,
            downVote: counts.downVotes,
            averageRating: counts.averageRating,
            ratingsCount: counts.ratingsCount,
        });
    }
    return counts;
});
const upsertOpinion = (postId, userId, set) => __awaiter(void 0, void 0, void 0, function* () {
    return recipeComments_modal_1.RecipeComments.findOneAndUpdate({ postId, userId }, { $set: set, $setOnInsert: { postId, userId } }, { new: true, upsert: true, runValidators: true });
});
/** Toggle a vote: same vote again removes it, opposite vote switches. */
const toggleVote = (postId, userId, vote) => __awaiter(void 0, void 0, void 0, function* () {
    yield assertPostAndUser(postId, userId);
    const existing = yield recipeComments_modal_1.RecipeComments.findOne({ postId, userId }).select("upVote downVote");
    const current = (existing === null || existing === void 0 ? void 0 : existing.upVote) ? 1 : (existing === null || existing === void 0 ? void 0 : existing.downVote) ? -1 : 0;
    const next = current === vote ? 0 : vote;
    yield upsertOpinion(postId, userId, {
        upVote: next === 1 ? 1 : 0,
        downVote: next === -1 ? 1 : 0,
    });
    const counts = yield recountAndSyncRecipe(postId);
    return Object.assign({ myVote: next }, counts);
});
const setComment = (postId, userId, comments) => __awaiter(void 0, void 0, void 0, function* () {
    yield assertPostAndUser(postId, userId);
    const doc = yield upsertOpinion(postId, userId, {
        comments: (comments !== null && comments !== void 0 ? comments : "").trim(),
    });
    return doc;
});
const setRate = (postId, userId, rate) => __awaiter(void 0, void 0, void 0, function* () {
    yield assertPostAndUser(postId, userId);
    const clamped = Math.max(0, Math.min(5, Math.round(rate)));
    yield upsertOpinion(postId, userId, { rate: clamped });
    const counts = yield recountAndSyncRecipe(postId);
    return Object.assign({ myRate: clamped }, counts);
});
/** Backwards-compatible unified write: only fields present are touched. */
const createCommentUpDownVoteAndRatingsIntoDB = (payload) => __awaiter(void 0, void 0, void 0, function* () {
    const { postId, userId, upVote, downVote, comments, rate } = payload !== null && payload !== void 0 ? payload : {};
    if (upVote)
        return toggleVote(postId, userId, 1);
    if (downVote)
        return toggleVote(postId, userId, -1);
    if (typeof comments === "string")
        return setComment(postId, userId, comments);
    if (typeof rate === "number")
        return setRate(postId, userId, rate);
    throw new appError_1.default(http_status_1.default.BAD_REQUEST, "Nothing to update");
});
const removeUserOpinionsFromRecipeIntoDB = (_d) => __awaiter(void 0, [_d], void 0, function* ({ postId, userId, }) { return setComment(postId, userId, ""); });
const getCommentsInfo = (postId, userId) => __awaiter(void 0, void 0, void 0, function* () {
    var _e;
    const [commentsCount, counts, mine] = yield Promise.all([
        comment_model_1.Comment.countDocuments({ postId }),
        recountAndSyncRecipe(postId, false),
        userId
            ? recipeComments_modal_1.RecipeComments.findOne({ postId, userId })
                .select("upVote downVote rate comments")
                .lean()
            : Promise.resolve(null),
    ]);
    return Object.assign(Object.assign({ comments: [], commentsCount }, counts), { myVote: (mine === null || mine === void 0 ? void 0 : mine.upVote) ? 1 : (mine === null || mine === void 0 ? void 0 : mine.downVote) ? -1 : 0, myRate: (_e = mine === null || mine === void 0 ? void 0 : mine.rate) !== null && _e !== void 0 ? _e : 0 });
});
/** One-time lazy migration of legacy opinion-comments into Comment docs. */
const migratedPosts = new Set();
const migrateLegacyComments = (postId) => __awaiter(void 0, void 0, void 0, function* () {
    if (migratedPosts.has(postId))
        return;
    migratedPosts.add(postId);
    const legacy = yield recipeComments_modal_1.RecipeComments.find({
        postId,
        comments: { $nin: ["", null] },
    }).lean();
    for (const l of legacy) {
        const dupe = yield comment_model_1.Comment.findOne({
            postId,
            userId: l.userId,
            text: l.comments,
        }).lean();
        if (!dupe)
            yield comment_model_1.Comment.create({ postId, userId: l.userId, text: l.comments });
    }
});
const listComments = (postId_2, ...args_2) => __awaiter(void 0, [postId_2, ...args_2], void 0, function* (postId, limit = 20, before) {
    yield migrateLegacyComments(postId);
    const q = { postId };
    if (before)
        q.createdAt = { $lt: new Date(before) };
    const comments = yield comment_model_1.Comment.find(q)
        .sort({ createdAt: -1 })
        .limit(Math.min(limit, 50))
        .populate("userId", "username profilePicture email isPremium")
        .lean();
    const total = yield comment_model_1.Comment.countDocuments({ postId });
    return { comments, total };
});
const addComment = (postId, userId, text) => __awaiter(void 0, void 0, void 0, function* () {
    const clean = (text || "").trim();
    if (!clean)
        throw new appError_1.default(400, "Comment cannot be empty");
    if (clean.length > 1000)
        throw new appError_1.default(400, "Comment is too long");
    const post = yield recipe_model_1.Recipe.findById(postId).select("_id").lean();
    if (!post)
        throw new appError_1.default(404, "Recipe not found");
    const created = yield comment_model_1.Comment.create({ postId, userId, text: clean });
    return comment_model_1.Comment.findById(created._id)
        .populate("userId", "username profilePicture email isPremium")
        .lean();
});
const editComment = (id, user, text) => __awaiter(void 0, void 0, void 0, function* () {
    const clean = (text || "").trim();
    if (!clean)
        throw new appError_1.default(400, "Comment cannot be empty");
    const comment = yield comment_model_1.Comment.findById(id);
    if (!comment)
        throw new appError_1.default(404, "Comment not found");
    if (String(comment.userId) !== String(user._id) && user.role !== "admin")
        throw new appError_1.default(403, "You can only edit your own comment");
    comment.text = clean.slice(0, 1000);
    comment.edited = true;
    yield comment.save();
    return comment_model_1.Comment.findById(id)
        .populate("userId", "username profilePicture email isPremium")
        .lean();
});
const deleteComment = (id, user) => __awaiter(void 0, void 0, void 0, function* () {
    const comment = yield comment_model_1.Comment.findById(id);
    if (!comment)
        throw new appError_1.default(404, "Comment not found");
    if (String(comment.userId) !== String(user._id) && user.role !== "admin")
        throw new appError_1.default(403, "You can only delete your own comment");
    yield comment_model_1.Comment.findByIdAndDelete(id);
    return { deleted: true, postId: comment.postId };
});
/** Toggle repost of someone else's post. */
const toggleRepost = (postId, userId) => __awaiter(void 0, void 0, void 0, function* () {
    const post = yield recipe_model_1.Recipe.findById(postId).select("user").lean();
    if (!post)
        throw new appError_1.default(404, "Recipe not found");
    if (String(post.user) === String(userId))
        throw new appError_1.default(400, "You cannot repost your own recipe");
    const existing = yield repost_model_1.Repost.findOne({ postId, userId });
    let reposted;
    if (existing) {
        yield repost_model_1.Repost.findByIdAndDelete(existing._id);
        reposted = false;
    }
    else {
        yield repost_model_1.Repost.create({ postId, userId });
        reposted = true;
    }
    const repostsCount = yield repost_model_1.Repost.countDocuments({ postId });
    return { reposted, repostsCount };
});
const getMyReposts = (userId, postIds) => __awaiter(void 0, void 0, void 0, function* () {
    if (!userId || !Array.isArray(postIds) || postIds.length === 0)
        return {};
    const docs = yield repost_model_1.Repost.find({ userId, postId: { $in: postIds.slice(0, 100) } })
        .select("postId").lean();
    const map = {};
    for (const d of docs)
        map[d.postId] = true;
    return map;
});
/** One query for the whole feed: current user's vote on many posts. */
const getMyVotes = (userId, postIds) => __awaiter(void 0, void 0, void 0, function* () {
    if (!userId || !Array.isArray(postIds) || postIds.length === 0)
        return {};
    const docs = yield recipeComments_modal_1.RecipeComments.find({
        userId,
        postId: { $in: postIds.slice(0, 100) },
    })
        .select("postId upVote downVote")
        .lean();
    const map = {};
    for (const d of docs)
        map[d.postId] = d.upVote ? 1 : d.downVote ? -1 : 0;
    return map;
});
exports.userOpinionsServices = {
    toggleRepost,
    getMyReposts,
    listComments,
    addComment,
    editComment,
    deleteComment,
    getMyVotes,
    createCommentUpDownVoteAndRatingsIntoDB,
    toggleVote,
    setComment,
    setRate,
    removeUserOpinionsFromRecipeIntoDB,
    getCommentsInfo,
};
