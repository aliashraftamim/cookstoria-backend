/* eslint-disable @typescript-eslint/no-explicit-any */
import httpStatus from "http-status";
import mongoose from "mongoose";
import AppError from "../../../error/appError";
import { SocietyMember } from "../SocietyMember/societyMember.model";
import { SocietyPost } from "../SocietyPost/societyPost.model";
import { ISocietyComment } from "./SocietyComment.interface";
import { SocietyPostComment } from "./SocietyComment.model";

const createSocietyPostCommentIntoDB = async (payload: ISocietyComment) => {
  if (!payload?.comment?.trim()) {
    throw new AppError(httpStatus.BAD_REQUEST, "Comment is empty");
  }
  // userId is the society-member record id; guests/non-members have none.
  const member =
    payload?.userId && mongoose.isValidObjectId(payload.userId as any)
      ? await SocietyMember.findById(payload.userId)
      : null;
  if (!member) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      "Join this society to comment"
    );
  }
  // postId is a society post, or a parent comment for replies.
  const parentExists =
    payload?.postId &&
    mongoose.isValidObjectId(payload.postId as any) &&
    ((await SocietyPost.exists({ _id: payload.postId })) ||
      (await SocietyPostComment.exists({ _id: payload.postId })));
  if (!parentExists) {
    throw new AppError(httpStatus.NOT_FOUND, "Post not found");
  }
  const result = await SocietyPostComment.create({
    ...payload,
    comment: payload.comment.trim(),
  });
  return result;
};

const getSocietyCommentFormDB = async (query: Record<string, unknown>) => {
  const filterQueryItems: any = {
    ...query,
  };
  const removableFields = ["sort", "limit", "page", "fields"];
  removableFields.forEach((field) => delete filterQueryItems[field]);

  const allRecipe = await SocietyPostComment.find(filterQueryItems);

  // Filter query
  const filterQuery = SocietyPostComment.find(filterQueryItems).populate({
    path: "userId",
    populate: {
      path: "userId",
    },
  });



  // sort
  let sort = "-updatedAt";
  if (query?.sort) {
    sort = query.sort as string;
  }
  const sortQuery = filterQuery.sort(sort);

  let page = 1;
  let limit = 0;
  let skip = 0;
  if (query?.limit) {
    limit = Number(query.limit) as number;
  }
  if (query?.page) {
    page = Number(query?.page) as number;
    skip = (page - 1) * limit;
  }

  const paginateQuery = sortQuery.skip(skip);

  const limitQuery = paginateQuery.limit(limit);

  let fields = "-__v";

  if (query?.fields) {
    fields = (query.fields as string).split(",").join(" ");
  }
  const filedLimitQuery = await limitQuery.select(fields);

  return {
    comments: filedLimitQuery,
    dataLength: allRecipe?.length,
  };
};
export const societyPostCommentService = {
  createSocietyPostCommentIntoDB,
  getSocietyCommentFormDB,
};
