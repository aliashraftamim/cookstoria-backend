/* eslint-disable @typescript-eslint/no-explicit-any */
import httpStatus from "http-status";
import { Types } from "mongoose";
import AppError from "../../error/appError";
import { User } from "../User/user.model";
import { Follow } from "./socialConnection.model";
import { DEMO_CHEF_EMAILS, ensureDemoChefs } from "./socialConnection.seed";

/**
 * Follow graph storage: one Follow doc per followed user —
 * { userId: String (the user being followed), followers: ObjectId[] }.
 * "Following" is the reverse lookup: Follow docs whose followers
 * contain the user.
 */

const USER_FIELDS = "username profilePicture bio";
const ACTIVE_USER = { isDeleted: { $ne: true }, status: { $ne: "blocked" } };
// Same test-account hiding rule as DirectMessage.
const NOT_TEST_USER = { username: { $not: /^(test|esc)\d/i } };

const shapeUser = (user: any, followingSet: Set<string>) => ({
  _id: String(user._id),
  username: user.username,
  profilePicture: user.profilePicture,
  ...(user.bio ? { bio: user.bio } : {}),
  isFollowing: followingSet.has(String(user._id)),
});

/** Ids of everyone `viewerId` follows (empty set for guests). */
const viewerFollowingSet = async (
  viewerId?: string
): Promise<Set<string>> => {
  if (!viewerId || !Types.ObjectId.isValid(viewerId)) return new Set();
  const docs = await Follow.find({ followers: viewerId })
    .select("userId")
    .lean();
  return new Set(docs.map((doc) => String(doc.userId)));
};

const assertUserExists = async (userId: string) => {
  if (!userId || !Types.ObjectId.isValid(userId)) {
    throw new AppError(httpStatus.NOT_FOUND, "User not found!");
  }
  const user = await User.isUserExistById(userId as any);
  if (!user) {
    throw new AppError(httpStatus.NOT_FOUND, "User not found!");
  }
  return user;
};

/** Counts must match the filtered lists: blocked/deleted users are
 * excluded from follower/following lists, so exclude them here too. */
const activeUserCount = async (ids: string[]) => {
  const valid = [...new Set(ids)].filter((id) => Types.ObjectId.isValid(id));
  if (valid.length === 0) return 0;
  return User.countDocuments({ _id: { $in: valid }, ...ACTIVE_USER });
};

const followersCountOf = async (userId: string) => {
  const doc = await Follow.findOne({ userId }).select("followers").lean();
  return activeUserCount((doc?.followers ?? []).map(String));
};

const followingCountOf = async (userId: string) => {
  const docs = await Follow.find({ followers: userId })
    .select("userId")
    .lean();
  return activeUserCount(docs.map((doc) => String(doc.userId)));
};

/** Follow target must exist and be active (not blocked/deleted). */
const assertFollowable = async (targetId: string) => {
  if (!targetId || !Types.ObjectId.isValid(targetId)) {
    throw new AppError(httpStatus.NOT_FOUND, "User not found!");
  }
  const user: any = await User.findById(targetId)
    .select("status isDeleted")
    .lean();
  if (!user || user.isDeleted) {
    throw new AppError(httpStatus.NOT_FOUND, "User not found!");
  }
  if (user.status === "blocked") {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "This user cannot be followed!"
    );
  }
  return user;
};

const followUser = async (viewerId: string, targetId: string) => {
  await assertFollowable(targetId);

  if (String(viewerId) === String(targetId)) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "You cannot follow yourself!"
    );
  }

  const existing = await Follow.findOne({ userId: String(targetId) })
    .select("followers")
    .lean();
  const alreadyFollowing = (existing?.followers ?? []).some(
    (follower) => String(follower) === String(viewerId)
  );

  // $addToSet + upsert: duplicate follows are idempotent, no error.
  const updated = await Follow.findOneAndUpdate(
    { userId: String(targetId) },
    { $addToSet: { followers: viewerId } },
    { new: true, upsert: true }
  ).lean();

  return {
    userId: String(targetId),
    followersCount: await activeUserCount(
      (updated?.followers ?? []).map(String)
    ),
    followingCount: await followingCountOf(String(targetId)),
    isFollowing: true,
    alreadyFollowing,
  };
};

const unfollowUser = async (viewerId: string, targetId: string) => {
  // No active-user check here: unfollowing a now-blocked/deleted user
  // must still work so the graph can be cleaned up.
  if (!targetId || !Types.ObjectId.isValid(targetId)) {
    throw new AppError(httpStatus.NOT_FOUND, "User not found!");
  }

  // Scoped to the target's own Follow doc and removes only the viewer.
  // (Previously this searched unscoped by followers, hitting any record.)
  // Idempotent: not following (or no record yet) is still a success.
  const updated = await Follow.findOneAndUpdate(
    { userId: String(targetId) },
    { $pull: { followers: viewerId } },
    { new: true }
  ).lean();

  return {
    userId: String(targetId),
    followersCount: await activeUserCount(
      (updated?.followers ?? []).map(String)
    ),
    followingCount: await followingCountOf(String(targetId)),
    isFollowing: false,
  };
};

const getFollowersById = async (userId: string, viewerId?: string) => {
  await ensureDemoChefs();
  await assertUserExists(userId);

  const [doc, followingSet, followingCount] = await Promise.all([
    Follow.findOne({ userId: String(userId) }).populate({
      path: "followers",
      select: USER_FIELDS,
      match: ACTIVE_USER,
    }),
    viewerFollowingSet(viewerId),
    followingCountOf(String(userId)),
  ]);

  const followers = ((doc?.followers as any[]) ?? [])
    .filter(Boolean)
    .map((user) => shapeUser(user, followingSet));

  return {
    userId: String(userId),
    followers,
    followersCount: followers.length,
    followingCount,
  };
};

const getFollowingById = async (userId: string, viewerId?: string) => {
  await ensureDemoChefs();
  await assertUserExists(userId);

  const [docs, followingSet, followersCount] = await Promise.all([
    Follow.find({ followers: userId }).select("userId").lean(),
    viewerFollowingSet(viewerId),
    followersCountOf(String(userId)),
  ]);

  const followedIds = docs
    .map((doc) => String(doc.userId))
    .filter((id) => Types.ObjectId.isValid(id));

  const users = await User.find({ _id: { $in: followedIds }, ...ACTIVE_USER })
    .select(USER_FIELDS)
    .lean();
  const userById = new Map(users.map((user) => [String(user._id), user]));

  const following = followedIds
    .map((id) => userById.get(id))
    .filter(Boolean)
    .map((user) => shapeUser(user, followingSet));

  return {
    userId: String(userId),
    following,
    followingCount: following.length,
    followersCount,
  };
};

const getSuggestions = async (viewerId?: string, limit = 12) => {
  await ensureDemoChefs();

  const followingSet = await viewerFollowingSet(viewerId);
  const excluded = new Set<string>(followingSet);
  if (viewerId) excluded.add(String(viewerId));

  // Demo chefs are always candidates (so the list is never empty);
  // recent real users join them. Popularity decides the final order.
  const [demoUsers, recentUsers] = await Promise.all([
    User.find({ email: { $in: DEMO_CHEF_EMAILS }, ...ACTIVE_USER })
      .select(USER_FIELDS)
      .lean(),
    User.find({
      email: { $nin: DEMO_CHEF_EMAILS },
      ...ACTIVE_USER,
      ...NOT_TEST_USER,
    })
      .select(USER_FIELDS)
      .sort({ _id: -1 })
      .limit(50)
      .lean(),
  ]);

  const candidates = [...demoUsers, ...recentUsers].filter(
    (user) => !excluded.has(String(user._id))
  );

  const followDocs = await Follow.find({
    userId: { $in: candidates.map((user) => String(user._id)) },
  })
    .select("userId followers")
    .lean();
  const allFollowerIds = followDocs.flatMap((doc) =>
    (doc.followers ?? []).map(String)
  );
  const activeFollowers = await User.find({
    _id: { $in: [...new Set(allFollowerIds)] },
    ...ACTIVE_USER,
  })
    .select("_id")
    .lean();
  const activeFollowerSet = new Set(
    activeFollowers.map((user) => String(user._id))
  );
  const countById = new Map(
    followDocs.map((doc) => [
      String(doc.userId),
      (doc.followers ?? []).filter((id: any) =>
        activeFollowerSet.has(String(id))
      ).length,
    ])
  );

  const suggestions = candidates
    .map((user) => ({
      ...shapeUser(user, followingSet),
      followersCount: countById.get(String(user._id)) ?? 0,
    }))
    .sort((a, b) => b.followersCount - a.followersCount)
    .slice(0, Math.min(Math.max(limit, 1), 50));

  return { suggestions };
};

const getAllFollows = async () => {
  return Follow.find().populate({
    path: "followers",
    select: USER_FIELDS,
    match: ACTIVE_USER,
  });
};

export const socialConnectivityServices = {
  followUser,
  unfollowUser,
  getFollowersById,
  getFollowingById,
  getSuggestions,
  getAllFollows,
};
