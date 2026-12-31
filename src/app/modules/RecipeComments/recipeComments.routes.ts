import { Router } from "express";
import auth from "../../middleware/auth";
import { userOpinionsController } from "./recipeComments.controller";

const router = Router();

// Writes require a verified login; the user comes from the token.
router.post("/my-votes", auth(), userOpinionsController.myVotes);
router.post("/repost", auth(), userOpinionsController.repost);
router.post("/vote", auth(), userOpinionsController.vote);
router.post("/comment", auth(), userOpinionsController.comment);
router.post("/create", auth(), userOpinionsController.createRecipeUserOpinion);
router.post("/comments", auth(), userOpinionsController.addComment);
router.patch("/comments/:id", auth(), userOpinionsController.editComment);
router.delete("/comments/:id", auth(), userOpinionsController.deleteComment);
router.get("/comments/:postId", userOpinionsController.listComments);
router.get("/:postId", userOpinionsController.getComments);

export const userOpinionRoutes = router;
