import { Router } from "express";
import { optionalAuth } from "../../middleware/auth";
import { feedController } from "./feed.controller";

const router = Router();

// Public newsfeed; personalizes (joined private societies) when logged in.
router.get("/", optionalAuth, feedController.getFeed);

export const feedRoutes = router;
