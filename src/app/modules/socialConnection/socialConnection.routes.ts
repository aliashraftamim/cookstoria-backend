import { Router } from "express";
import auth, { optionalAuth } from "../../middleware/auth";
import validateRequest from "../../middleware/validateRequest";
import { socialConnectivityController } from "./socialConnection.controller";
import { socialConnectivityValidation } from "./socialConnection.validation";

const router = Router();

// Writes require login; the follower/unfollower is the token's user.
router.post(
  "/follow",
  auth(),
  validateRequest(socialConnectivityValidation.followUser),
  socialConnectivityController.createAFollower
);
router.post("/unfollow/:id", auth(), socialConnectivityController.unfollowAUser);

// Reads are public; optionalAuth personalizes isFollowing when logged in.
router.get(
  "/suggestions",
  optionalAuth,
  socialConnectivityController.getSuggestions
);
router.get(
  "/follow/:id",
  optionalAuth,
  socialConnectivityController.getFollowersById
);
router.get(
  "/following/:id",
  optionalAuth,
  socialConnectivityController.getFollowingById
);
// Full follow graph dump: authenticated only (was public).
router.get("/follow", auth(), socialConnectivityController.getFollowers);

export const socialConnectivityRoutes = router;
