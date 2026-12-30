import catchAsync from "../../utils/catchAsync";
import { userOpinionsServices } from "./recipeComments.service";

const vote = catchAsync(async (req, res) => {
  const { postId, userId, vote: v } = req.body ?? {};
  const result = await userOpinionsServices.toggleVote(
    postId,
    userId,
    v === -1 ? -1 : 1
  );
  res.status(200).json({ success: true, message: "Vote updated", data: result });
});

const comment = catchAsync(async (req, res) => {
  const { postId, userId, comments } = req.body ?? {};
  const result = await userOpinionsServices.setComment(postId, userId, comments);
  res.status(200).json({ success: true, message: "Comment saved", data: result });
});

const createRecipeUserOpinion = catchAsync(async (req, res) => {
  const result =
    await userOpinionsServices.createCommentUpDownVoteAndRatingsIntoDB(req.body);
  res.status(200).json({
    success: true,
    message: "Recipe status successfully updated!",
    data: result,
  });
});

const removeUserOpinions = catchAsync(async (req, res) => {
  const result = await userOpinionsServices.removeUserOpinionsFromRecipeIntoDB({
    postId: req.query.postId as string,
    userId: req.query.userId as string,
  });
  res.status(200).json({
    success: true,
    message: "Recipe status successfully updated!",
    data: result,
  });
});

const getComments = catchAsync(async (req, res) => {
  const result = await userOpinionsServices.getCommentsInfo(
    req.params.postId,
    req.query.userId as string | undefined
  );
  if (!req.query.userId) {
    res.setHeader("Cache-Control", "public, s-maxage=30, stale-while-revalidate=120");
  }
  res.status(200).json({
    success: true,
    message: "Recipe comments successfully retrieved!",
    data: result,
  });
});

const myVotes = catchAsync(async (req, res) => {
  const { userId, postIds } = req.body ?? {};
  const result = await userOpinionsServices.getMyVotes(userId, postIds);
  res.status(200).json({ success: true, message: "My votes", data: result });
});

export const userOpinionsController = {
  myVotes,
  vote,
  comment,
  createRecipeUserOpinion,
  removeUserOpinions,
  getComments,
};
