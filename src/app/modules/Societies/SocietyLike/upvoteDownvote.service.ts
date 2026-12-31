import httpStatus from "http-status";
import mongoose, { ObjectId } from "mongoose";
import AppError from "../../../error/appError";
import { SocietyMember } from "../SocietyMember/societyMember.model";
import { SocietyPost } from "../SocietyPost/societyPost.model";
import { UpvoteDownvote } from "./upvoteDownvote.model";

const createOrUpdateUpvoteDownvoteIntoDB = async (payload: {
  postId: ObjectId;
  userId: ObjectId;
  voteType: "upvote" | "downvote";
}) => {
  const { postId, userId, voteType } = payload;
  if (!["upvote", "downvote"].includes(voteType)) {
    throw new AppError(httpStatus.BAD_REQUEST, "Invalid vote type");
  }
  const member =
    userId && mongoose.isValidObjectId(userId as any)
      ? await SocietyMember.findById(userId)
      : null;
  if (!member) {
    throw new AppError(httpStatus.FORBIDDEN, "Join this society to vote");
  }
  const post =
    postId && mongoose.isValidObjectId(postId as any)
      ? await SocietyPost.findById(postId).select("societyId")
      : null;
  if (!post) {
    throw new AppError(httpStatus.NOT_FOUND, "Post not found");
  }
  if (String(member.societyId) !== String(post.societyId)) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      "Join this society to vote"
    );
  }
  try {

    const result = await UpvoteDownvote.findOneAndUpdate(
      { postId, userId },
      { voteType, createdAt: new Date() },
      { upsert: true, new: true }
    );

    return result;
  } catch (error) {
    console.error("Error creating or updating Upvote Downvote:", error);
    throw error;
  }
};

const getUpvoteDownvoteFromDB = async (postId: ObjectId) => {
  const upvote = await UpvoteDownvote.find({ postId, voteType: "upvote" });
  const downvote = await UpvoteDownvote.find({ postId, voteType: "downvote" });
  return { upvote, downvote };
};

export const upvoteDownvoteService = {
  createOrUpdateUpvoteDownvoteIntoDB,
  getUpvoteDownvoteFromDB,
};
