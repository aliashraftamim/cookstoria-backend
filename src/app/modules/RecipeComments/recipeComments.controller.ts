import catchAsync from "../../utils/catchAsync";
import { userOpinionsServices } from "./recipeComments.service";

/** The acting user always comes from the verified JWT, never the body. */
const uid = (req: any) => String(req.user._id);

const vote = catchAsync(async (req, res) => {
  const { postId, vote: v } = req.body ?? {};
  const result = await userOpinionsServices.toggleVote(postId, uid(req), v === -1 ? -1 : 1);
  res.status(200).json({ success: true, message: "Vote updated", data: result });
});

const comment = catchAsync(async (req, res) => {
  const { postId, comments, text } = req.body ?? {};
  const result = await userOpinionsServices.addComment(postId, uid(req), text ?? comments);
  res.status(200).json({ success: true, message: "Comment saved", data: result });
});

const listComments = catchAsync(async (req, res) => {
  const result = await userOpinionsServices.listComments(
    req.params.postId,
    Number(req.query.limit) || 20,
    req.query.before as string | undefined
  );
  res.status(200).json({ success: true, message: "Comments", data: result });
});

const addComment = catchAsync(async (req, res) => {
  const { postId, text } = req.body ?? {};
  const result = await userOpinionsServices.addComment(postId, uid(req), text);
  res.status(201).json({ success: true, message: "Comment added", data: result });
});

const editComment = catchAsync(async (req, res) => {
  const result = await userOpinionsServices.editComment(req.params.id, (req as any).user, req.body?.text);
  res.status(200).json({ success: true, message: "Comment updated", data: result });
});

const deleteComment = catchAsync(async (req, res) => {
  const result = await userOpinionsServices.deleteComment(req.params.id, (req as any).user);
  res.status(200).json({ success: true, message: "Comment deleted", data: result });
});

const createRecipeUserOpinion = catchAsync(async (req, res) => {
  const result = await userOpinionsServices.createCommentUpDownVoteAndRatingsIntoDB({
    ...req.body,
    userId: uid(req),
  });
  res.status(200).json({ success: true, message: "Recipe status successfully updated!", data: result });
});

const getComments = catchAsync(async (req, res) => {
  const result = await userOpinionsServices.getCommentsInfo(
    req.params.postId,
    req.query.userId as string | undefined
  );
  if (!req.query.userId) {
    res.setHeader("Cache-Control", "public, s-maxage=30, stale-while-revalidate=120");
  }
  res.status(200).json({ success: true, message: "Recipe comments successfully retrieved!", data: result });
});

const myVotes = catchAsync(async (req, res) => {
  const [votes, reposts] = await Promise.all([
    userOpinionsServices.getMyVotes(uid(req), req.body?.postIds),
    userOpinionsServices.getMyReposts(uid(req), req.body?.postIds),
  ]);
  res.status(200).json({ success: true, message: "My votes", data: { votes, reposts } });
});

const repost = catchAsync(async (req, res) => {
  const result = await userOpinionsServices.toggleRepost(req.body?.postId, uid(req));
  res.status(200).json({ success: true, message: "Repost updated", data: result });
});

export const userOpinionsController = {
  myVotes, repost, vote, comment, listComments, addComment, editComment, deleteComment,
  createRecipeUserOpinion, getComments,
};
