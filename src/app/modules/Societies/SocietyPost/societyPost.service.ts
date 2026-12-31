/* eslint-disable @typescript-eslint/no-explicit-any */
import httpStatus from "http-status";
import mongoose from "mongoose";
import AppError from "../../../error/appError";
import { Society } from "../Society/society.model";
import { SocietyMember } from "../SocietyMember/societyMember.model";
import { ISocietyPost } from "./societyPost.interface";
import { SocietyPost } from "./societyPost.model";

const stripTags = (html: string) =>
  html
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .trim();

const createSocietyPostIntoDB = async (payload: ISocietyPost, image: any) => {
  const society: any = mongoose.isValidObjectId(payload?.societyId as any)
    ? await Society.findById(payload.societyId)
    : null;
  if (!society || society.isBlocked || society.isDeleted) {
    throw new AppError(httpStatus.NOT_FOUND, "Society does not exist!");
  }

  // payload.userId may be the member-record id (joined members) or the
  // raw user id (society admin without a member record yet).
  let member: any = null;
  if (mongoose.isValidObjectId(payload?.userId as any)) {
    member = await SocietyMember.findById(payload.userId);
    if (member && String(member.societyId) !== String(payload.societyId)) {
      member = null;
    }
    if (!member) {
      member = await SocietyMember.findOne({
        societyId: payload.societyId,
        userId: payload.userId,
      });
    }
  }
  if (!member && String(society.admin) === String(payload?.userId)) {
    member = await SocietyMember.findOneAndUpdate(
      { societyId: payload.societyId, userId: payload.userId },
      { $set: { role: "Admin" } },
      { upsert: true, new: true }
    );
  }
  if (!member) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      "Join this society to post"
    );
  }

  const imageUrl = image || (payload as any).imageUrl;
  const pollOptions = Array.isArray((payload as any).pollOptions)
    ? (payload as any).pollOptions
        .map((o: any) => String(o).trim())
        .filter(Boolean)
    : undefined;

  if (pollOptions !== undefined) {
    if (pollOptions.length < 2) {
      throw new AppError(
        httpStatus.BAD_REQUEST,
        "A poll needs at least 2 choices"
      );
    }
    if (
      new Set(pollOptions.map((o: string) => o.toLowerCase())).size !==
      pollOptions.length
    ) {
      throw new AppError(
        httpStatus.BAD_REQUEST,
        "Poll choices must be different from each other"
      );
    }
  }
  if (!stripTags(payload?.content ?? "") && !imageUrl && !pollOptions?.length) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "Write something or upload an image first"
    );
  }

  const result = await SocietyPost.create({
    societyId: payload.societyId,
    userId: member._id,
    content: payload.content ?? "",
    imageUrl,
    ...(pollOptions?.length ? { pollOptions } : {}),
  });

  return result;
};

const getSocietyPostFromDB = async (societyId: string, actor?: any) => {
  if (!mongoose.isValidObjectId(societyId)) return [];
  const society: any = await Society.findById(societyId);
  if (!society || society.isBlocked || society.isDeleted) {
    if (actor?.role !== "admin") {
      throw new AppError(httpStatus.NOT_FOUND, "Society does not exist!");
    }
  }
  if (society?.privacyType === "Private" && actor?.role !== "admin") {
    const actorId = actor?._id ?? actor?.id;
    const isAdmin = actorId && String(society.admin) === String(actorId);
    const isMember =
      actorId &&
      (await SocietyMember.exists({ societyId, userId: actorId }));
    if (!isAdmin && !isMember) {
      throw new AppError(
        httpStatus.FORBIDDEN,
        "This society is private — posts are only visible to members"
      );
    }
  }

  const result = await SocietyPost.find({ societyId })
    .sort({ createdAt: -1 })
    .populate({
      path: "userId",
      populate: {
        path: "userId",
        select: "username profilePicture isPremium",
      },
    });

  return result;
};

const votePoll = async (postId: string, userId: string, optionIndex: number) => {
  const post: any = await SocietyPost.findById(postId);
  if (!post || !post.pollOptions?.length)
    throw new AppError(httpStatus.NOT_FOUND, "Poll not found");
  if (optionIndex < 0 || optionIndex >= post.pollOptions.length)
    throw new AppError(httpStatus.BAD_REQUEST, "Invalid option");
  // Private-society polls are members/admin only.
  const society: any = await Society.findById(post.societyId);
  if (society?.privacyType === "Private") {
    const isAdmin = String(society.admin) === String(userId);
    const isMember = await SocietyMember.exists({
      societyId: post.societyId,
      userId,
    });
    if (!isAdmin && !isMember) {
      throw new AppError(
        httpStatus.FORBIDDEN,
        "This society is private — polls are for members only"
      );
    }
  }
  post.pollVotes = (post.pollVotes ?? []).filter(
    (v: any) => String(v.userId) !== String(userId)
  );
  post.pollVotes.push({ userId, optionIndex });
  await post.save();
  return post;
};

export const societyPostService = {
  votePoll,
  createSocietyPostIntoDB,
  getSocietyPostFromDB,
};
