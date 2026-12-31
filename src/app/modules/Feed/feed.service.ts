/* eslint-disable @typescript-eslint/no-explicit-any */
import { Recipe } from "../Recipe/recipe.model";
import { Society } from "../Societies/Society/society.model";
import { SocietyMember } from "../Societies/SocietyMember/societyMember.model";
import { SocietyPost } from "../Societies/SocietyPost/societyPost.model";

/**
 * Unified social newsfeed: published recipe (feed) posts mixed with
 * society posts, newest first, cursor-paginated by createdAt.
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
  const before = cursor ? new Date(cursor) : undefined;
  const dateFilter =
    before && !isNaN(before.getTime()) ? { createdAt: { $lt: before } } : {};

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
    memberships.forEach((m) => visibleSocietyIds.add(String(m.societyId)));
    administered.forEach((s) => visibleSocietyIds.add(String(s._id)));
  }

  // Fetch limit+1 from each source, merge, slice — cursor stays exact
  // because both sources are sorted by the same key (createdAt desc).
  const [recipes, societyPosts] = await Promise.all([
    Recipe.find({ isDeleted: false, status: "publish", ...dateFilter })
      .sort({ createdAt: -1 })
      .limit(limit + 1)
      .populate("user", "username profilePicture isPremium bio")
      .lean(),
    SocietyPost.find({
      societyId: { $in: [...visibleSocietyIds] },
      ...dateFilter,
    })
      .sort({ createdAt: -1 })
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
      recipe,
    })),
    ...societyPosts.map((post: any) => ({
      type: "society_post" as const,
      createdAt: post.createdAt,
      post,
    })),
  ].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  const page = items.slice(0, limit);
  const hasMore = items.length > limit;
  const nextCursor = hasMore
    ? new Date(page[page.length - 1].createdAt).toISOString()
    : null;

  return { items: page, nextCursor, hasMore };
};

export const feedService = { getFeedFromDB };
