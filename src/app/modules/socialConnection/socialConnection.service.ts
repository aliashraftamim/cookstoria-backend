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

const followersCountOf = async (userId: string) => {
  const doc = await Follow.findOne({ userId }).select("followers").lean();
  return doc?.followers?.length ?? 0;
};

const followingCountOf = async (userId: string) =>
  Follow.countDocuments({ followers: userId });

const followUser = async (viewerId: string, targetId: string) => {
  await assertUserExists(targetId);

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
    followersCount: updated?.followers?.length ?? 0,
    followingCount: await followingCountOf(String(targetId)),
    isFollowing: true,
    alreadyFollowing,
  };
};

const unfollowUser = async (viewerId: string, targetId: string) => {
  await assertUserExists(targetId);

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
    followersCount: updated?.followers?.length ?? 0,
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
  const countById = new Map(
    followDocs.map((doc) => [String(doc.userId), doc.followers?.length ?? 0])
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
