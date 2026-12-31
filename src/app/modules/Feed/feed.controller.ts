/* eslint-disable @typescript-eslint/no-explicit-any */
import { Request, Response } from "express";
import { Types } from "mongoose";
import catchAsync from "../../utils/catchAsync";
import { feedService } from "./feed.service";

const getFeed = catchAsync(async (req: Request, res: Response) => {
  const fromToken = (req as any).user?._id ?? (req as any).user?.id;
  const viewerId =
    fromToken && Types.ObjectId.isValid(String(fromToken))
      ? String(fromToken)
      : undefined;

  const result = await feedService.getFeedFromDB(
    viewerId,
    typeof req.query.cursor === "string" ? req.query.cursor : undefined,
    Number(req.query.limit) || 10
  );

  res.status(200).json({
    success: true,
    message: "Newsfeed retrieved successfully!!",
    data: result,
  });
});

export const feedController = { getFeed };
