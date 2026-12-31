import { Router } from "express";
import { multerUpload } from "../../../config/multer.config";
import { parseBody } from "../../../middleware/parseBody";
import auth, { optionalAuth } from "../../../middleware/auth";
import { societyPostController } from "./societyPost.controller";

const router = Router();

router.post(
  "/create",
  multerUpload.single("image"),
  parseBody,
  societyPostController.createSocietyPost
);

router.post("/poll-vote", auth(), societyPostController.votePoll);
router.get("/:id", optionalAuth, societyPostController.getSocietyPost);

export const societyPostRoutes = router;
