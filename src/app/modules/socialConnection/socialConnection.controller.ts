/* eslint-disable @typescript-eslint/no-explicit-any */
import { Request, Response } from "express";
import catchAsync from "../../utils/catchAsync";
import { socialConnectivityServices } from "./socialConnection.service";

const uid = (req: any) => req.user?._id ?? req.user?.id;

/**
 * Viewer for optional-auth GETs: only the logged-in user from a valid
 * token (optionalAuth middleware). No ?viewerId= fallback — that let
 * anyone impersonate a viewer to read their isFollowing state.
 */
const viewerIdOf = (req: Request): string | undefined => {
  const fromToken = uid(req);
  return fromToken ? String(fromToken) : undefined;
};

const createAFollower = catchAsync(async (req: Request, res: Response) => {
  // Follower is always the authenticated user. A legacy `followers`
  // field in the body is accepted by validation but ignored.
  const result = await socialConnectivityServices.followUser(
    String(uid(req)),
    req.body.userId
  );

  res.status(200).json({
    success: true,
    message: result.alreadyFollowing
      ? "Already following this user!!"
      : "Successfully followed user!!",
    data: result,
  });
});

const unfollowAUser = catchAsync(async (req: Request, res: Response) => {
  const result = await socialConnectivityServices.unfollowUser(
    String(uid(req)),
    req.params.id
  );

  res.status(200).json({
    success: true,
    message: "Successfully unfollowed user!!",
    data: result,
  });
});

const getFollowersById = catchAsync(async (req: Request, res: Response) => {
  const result = await socialConnectivityServices.getFollowersById(
    req.params.id,
    viewerIdOf(req)
  );
  res.status(200).json({
    success: true,
    message: "Followers retrieved successful!!",
    data: result,
  });
});

const getFollowingById = catchAsync(async (req: Request, res: Response) => {
  const result = await socialConnectivityServices.getFollowingById(
    req.params.id,
    viewerIdOf(req)
  );
  res.status(200).json({
    success: true,
    message: "Following retrieved successful!!",
    data: result,
  });
});

const getSuggestions = catchAsync(async (req: Request, res: Response) => {
  const limit = Number(req.query.limit) || 12;
  const result = await socialConnectivityServices.getSuggestions(
    viewerIdOf(req),
    limit
  );
  res.status(200).json({
    success: true,
    message: "Suggestions retrieved successful!!",
    data: result,
  });
});

const getFollowers = catchAsync(async (req: Request, res: Response) => {
  const result = await socialConnectivityServices.getAllFollows();
  res.status(200).json({
    success: true,
    message: "Followers retrieved successful!!",
    data: result,
  });
});

export const socialConnectivityController = {
  createAFollower,
  unfollowAUser,
  getFollowersById,
  getFollowingById,
  getSuggestions,
  getFollowers,
};
