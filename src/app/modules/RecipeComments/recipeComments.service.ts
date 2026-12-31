/* eslint-disable @typescript-eslint/no-explicit-any */
import httpStatus from "http-status";
import AppError from "../../error/appError";
import { Recipe } from "../Recipe/recipe.model";
import { User } from "../User/user.model";
import { Comment } from "./comment.model";
import { Repost } from "./repost.model";
import { RecipeComments } from "./recipeComments.modal";

/**
 * One "opinion" document per (post, user) holding that user's vote,
 * comment and rating. All writes are field-scoped upserts so voting
 * never clobbers a comment and commenting never clobbers a vote.
 * Vote counts are always recomputed from the opinion documents and
 * mirrored onto the recipe, so counters can never drift.
 */

const assertPostAndUser = async (postId: string, userId: string) => {
  if (!postId || !userId) {
    throw new AppError(httpStatus.BAD_REQUEST, "postId and userId are required");
  }
  const [post, user] = await Promise.all([
    Recipe.findById(postId).select("_id"),
    User.isUserExistById(userId as any),
  ]);
  if (!post) throw new AppError(httpStatus.NOT_FOUND, "Post does not exist!!");
  if (!user) throw new AppError(httpStatus.UNAUTHORIZED, "User does not exist!!");
};

const recountAndSyncRecipe = async (postId: string, sync = true) => {
  const [agg] = await RecipeComments.aggregate([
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
    upVotes: agg?.upVotes ?? 0,
    downVotes: agg?.downVotes ?? 0,
    averageRating: agg?.ratingsCount
      ? Number((agg.ratingTotal / agg.ratingsCount).toFixed(1))
      : 0,
    ratingsCount: agg?.ratingsCount ?? 0,
  };
  if (sync) {
    await Recipe.findByIdAndUpdate(postId, {
      upVote: counts.upVotes,
      downVote: counts.downVotes,
      averageRating: counts.averageRating,
      ratingsCount: counts.ratingsCount,
    });
  }
  return counts;
};

const upsertOpinion = async (
  postId: string,
  userId: string,
  set: Record<string, unknown>
) =>
  RecipeComments.findOneAndUpdate(
    { postId, userId },
    { $set: set, $setOnInsert: { postId, userId } },
    { new: true, upsert: true, runValidators: true }
  );

/** Toggle a vote: same vote again removes it, opposite vote switches. */
const toggleVote = async (postId: string, userId: string, vote: 1 | -1) => {
  await assertPostAndUser(postId, userId);
  const existing = await RecipeComments.findOne({ postId, userId }).select(
    "upVote downVote"
  );
  const current = existing?.upVote ? 1 : existing?.downVote ? -1 : 0;
  const next = current === vote ? 0 : vote;
  await upsertOpinion(postId, userId, {
    upVote: next === 1 ? 1 : 0,
    downVote: next === -1 ? 1 : 0,
  });
  const counts = await recountAndSyncRecipe(postId);
  return { myVote: next, ...counts };
};

const setComment = async (postId: string, userId: string, comments: string) => {
  await assertPostAndUser(postId, userId);
  const doc = await upsertOpinion(postId, userId, {
    comments: (comments ?? "").trim(),
  });
  return doc;
};

const setRate = async (postId: string, userId: string, rate: number) => {
  await assertPostAndUser(postId, userId);
  const clamped = Math.max(0, Math.min(5, Math.round(rate)));
  await upsertOpinion(postId, userId, { rate: clamped });
  const counts = await recountAndSyncRecipe(postId);
  return { myRate: clamped, ...counts };
};

/** Backwards-compatible unified write: only fields present are touched. */
const createCommentUpDownVoteAndRatingsIntoDB = async (payload: any) => {
  const { postId, userId, upVote, downVote, comments, rate } = payload ?? {};
  if (upVote) return toggleVote(postId, userId, 1);
  if (downVote) return toggleVote(postId, userId, -1);
  if (typeof comments === "string") return setComment(postId, userId, comments);
  if (typeof rate === "number") return setRate(postId, userId, rate);
  throw new AppError(httpStatus.BAD_REQUEST, "Nothing to update");
};

const removeUserOpinionsFromRecipeIntoDB = async ({
  postId,
  userId,
}: {
  postId: string;
  userId: string;
}) => setComment(postId, userId, "");

const getCommentsInfo = async (postId: string, userId?: string) => {
  const [commentsCount, counts, mine] = await Promise.all([
    Comment.countDocuments({ postId }),
    recountAndSyncRecipe(postId, false),
    userId
      ? RecipeComments.findOne({ postId, userId })
          .select("upVote downVote rate comments")
          .lean()
      : Promise.resolve(null),
  ]);
  return {
    comments: [],
    commentsCount,
    ...counts,
    myVote: mine?.upVote ? 1 : mine?.downVote ? -1 : 0,
    myRate: mine?.rate ?? 0,
  };
};


/** One-time lazy migration of legacy opinion-comments into Comment docs. */
const migratedPosts = new Set<string>();
const migrateLegacyComments = async (postId: string) => {
  if (migratedPosts.has(postId)) return;
  migratedPosts.add(postId);
  const legacy = await RecipeComments.find({
    postId,
    comments: { $nin: ["", null] },
  }).lean();
  for (const l of legacy as any[]) {
    const dupe = await Comment.findOne({
      postId,
      userId: l.userId,
      text: l.comments,
    }).lean();
    if (!dupe) await Comment.create({ postId, userId: l.userId, text: l.comments });
  }
};

const listComments = async (postId: string, limit = 20, before?: string) => {
  await migrateLegacyComments(postId);
  const q: any = { postId };
  if (before) q.createdAt = { $lt: new Date(before) };
  const comments = await Comment.find(q)
    .sort({ createdAt: -1 })
    .limit(Math.min(limit, 50))
    .populate("userId", "username profilePicture email isPremium")
    .lean();
  const total = await Comment.countDocuments({ postId });
  return { comments, total };
};

const addComment = async (postId: string, userId: string, text: string) => {
  const clean = (text || "").trim();
  if (!clean) throw new AppError(400, "Comment cannot be empty");
  if (clean.length > 1000) throw new AppError(400, "Comment is too long");
  const post = await Recipe.findById(postId).select("_id").lean();
  if (!post) throw new AppError(404, "Recipe not found");
  const created = await Comment.create({ postId, userId, text: clean });
  return Comment.findById(created._id)
    .populate("userId", "username profilePicture email isPremium")
    .lean();
};

const editComment = async (id: string, user: any, text: string) => {
  const clean = (text || "").trim();
  if (!clean) throw new AppError(400, "Comment cannot be empty");
  const comment: any = await Comment.findById(id);
  if (!comment) throw new AppError(404, "Comment not found");
  if (String(comment.userId) !== String(user._id) && user.role !== "admin")
    throw new AppError(403, "You can only edit your own comment");
  comment.text = clean.slice(0, 1000);
  comment.edited = true;
  await comment.save();
  return Comment.findById(id)
    .populate("userId", "username profilePicture email isPremium")
    .lean();
};

const deleteComment = async (id: string, user: any) => {
  const comment: any = await Comment.findById(id);
  if (!comment) throw new AppError(404, "Comment not found");
  if (String(comment.userId) !== String(user._id) && user.role !== "admin")
    throw new AppError(403, "You can only delete your own comment");
  await Comment.findByIdAndDelete(id);
  return { deleted: true, postId: comment.postId };
};

/** Toggle repost of someone else's post. */
const toggleRepost = async (postId: string, userId: string) => {
  const post: any = await Recipe.findById(postId).select("user").lean();
  if (!post) throw new AppError(404, "Recipe not found");
  if (String(post.user) === String(userId))
    throw new AppError(400, "You cannot repost your own recipe");
  const existing = await Repost.findOne({ postId, userId });
  let reposted: boolean;
  if (existing) {
    await Repost.findByIdAndDelete(existing._id);
    reposted = false;
  } else {
    await Repost.create({ postId, userId });
    reposted = true;
  }
  const repostsCount = await Repost.countDocuments({ postId });
  return { reposted, repostsCount };
};

const getMyReposts = async (userId: string, postIds: string[]) => {
  if (!userId || !Array.isArray(postIds) || postIds.length === 0) return {};
  const docs = await Repost.find({ userId, postId: { $in: postIds.slice(0, 100) } })
    .select("postId").lean();
  const map: Record<string, boolean> = {};
  for (const d of docs) map[d.postId] = true;
  return map;
};

/** One query for the whole feed: current user's vote on many posts. */
const getMyVotes = async (userId: string, postIds: string[]) => {
  if (!userId || !Array.isArray(postIds) || postIds.length === 0) return {};
  const docs = await RecipeComments.find({
    userId,
    postId: { $in: postIds.slice(0, 100) },
  })
    .select("postId upVote downVote")
    .lean();
  const map: Record<string, number> = {};
  for (const d of docs) map[d.postId] = d.upVote ? 1 : d.downVote ? -1 : 0;
  return map;
};

export const userOpinionsServices = {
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
