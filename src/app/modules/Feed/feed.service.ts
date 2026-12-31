/* eslint-disable @typescript-eslint/no-explicit-any */
import httpStatus from "http-status";
import { Types } from "mongoose";
import AppError from "../../error/appError";
import { Recipe } from "../Recipe/recipe.model";
import { Society } from "../Societies/Society/society.model";
import { SocietyMember } from "../Societies/SocietyMember/societyMember.model";
import { SocietyPost } from "../Societies/SocietyPost/societyPost.model";

/**
 * Unified social newsfeed: published recipe (feed) posts mixed with
 * society posts, newest first, cursor-paginated by a composite
 * (createdAt, _id) cursor so same-millisecond posts are not skipped.
 * Cursor format: "<createdAt ISO>|<_id>" (legacy bare-ISO cursors are
 * still accepted). An unparseable cursor is a 400, not a silent reset.
 *
 * Society visibility: posts from Public societies for everyone, plus
 * Private societies the viewer joined (member or admin). Guests only
 * see public society posts.
 *
 * Response item shape:
 *   { type: "recipe",       createdAt, recipe: <Recipe doc, user populated> }
 *   { type: "society_post", createdAt, post:   <SocietyPost doc,
 *        societyId populated (name/cover/privacy), userId.userId = author> }
 */
const getFeedFromDB = async (
  viewerId: string | undefined,
  cursor: string | undefined,
  limitRaw: number
) => {
  const limit = Math.min(Math.max(limitRaw || 10, 1), 30);
  let dateFilter: any = {};
  if (cursor) {
    const [datePart, idPart, ...rest] = cursor.split("|");
    const before = new Date(datePart);
    if (
      rest.length > 0 ||
      isNaN(before.getTime()) ||
      (idPart !== undefined && !Types.ObjectId.isValid(idPart))
    ) {
      throw new AppError(httpStatus.BAD_REQUEST, "Invalid feed cursor");
    }
    dateFilter = idPart
      ? {
          $or: [
            { createdAt: { $lt: before } },
            { createdAt: before, _id: { $lt: new Types.ObjectId(idPart) } },
          ],
        }
      : { createdAt: { $lt: before } };
  }

  // Which societies' posts may this viewer see?
  const publicSocieties = await Society.find({
    privacyType: "Public",
    isDeleted: { $ne: true },
    isBlocked: { $ne: true },
  }).select("_id");
  const visibleSocietyIds = new Set(publicSocieties.map((s) => String(s._id)));

  if (viewerId) {
    const [memberships, administered] = await Promise.all([
      SocietyMember.find({ userId: viewerId }).select("societyId"),
      Society.find({ admin: viewerId }).select("_id"),
    ]);
    // Joined/administered (incl. Private) societies are visible only
    // while not deleted/blocked — membership alone is not enough.
    const joinedIds = [
      ...memberships.map((m) => String(m.societyId)),
      ...administered.map((s) => String(s._id)),
    ];
    if (joinedIds.length > 0) {
      const joinedVisible = await Society.find({
        _id: { $in: joinedIds },
        isDeleted: { $ne: true },
        isBlocked: { $ne: true },
      }).select("_id");
      joinedVisible.forEach((s) => visibleSocietyIds.add(String(s._id)));
    }
  }

  // Fetch limit+1 from each source, merge, slice — cursor stays exact
  // because both sources are sorted by the same key (createdAt desc).
  const [recipes, societyPosts] = await Promise.all([
    Recipe.find({ isDeleted: { $ne: true }, status: "publish", ...dateFilter })
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit + 1)
      .populate("user", "username profilePicture isPremium bio")
      .lean(),
    SocietyPost.find({
      societyId: { $in: [...visibleSocietyIds] },
      ...dateFilter,
    })
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit + 1)
      .populate("societyId", "societyName coverImage privacyType")
      .populate({
        path: "userId",
        populate: {
          path: "userId",
          select: "username profilePicture isPremium bio",
        },
      })
      .lean(),
  ]);

  const items = [
    ...recipes.map((recipe: any) => ({
      type: "recipe" as const,
      createdAt: recipe.createdAt,
      _id: String(recipe._id),
      recipe,
    })),
    ...societyPosts.map((post: any) => ({
      type: "society_post" as const,
      createdAt: post.createdAt,
      _id: String(post._id),
      post,
    })),
  ].sort((a, b) => {
    const byTime =
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    if (byTime !== 0) return byTime;
    return a._id < b._id ? 1 : a._id > b._id ? -1 : 0;
  });

  const page = items.slice(0, limit);
  const hasMore = items.length > limit;
  const last = page[page.length - 1];
  const nextCursor =
    hasMore && last
      ? `${new Date(last.createdAt).toISOString()}|${last._id}`
      : null;

  return { items: page, nextCursor, hasMore };
};

export const feedService = { getFeedFromDB };
