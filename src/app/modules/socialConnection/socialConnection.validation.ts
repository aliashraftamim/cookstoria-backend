import { z } from "zod";

const followUser = z.object({
  body: z.object({
    // The user being followed. The follower comes from the auth token.
    userId: z.string().min(1, "userId is required"),
    // Legacy field from the old client; accepted but ignored.
    followers: z.any().optional(),
  }),
});

export const socialConnectivityValidation = {
  followUser,
};
