import { Router } from "express";
import { userOpinionsController } from "./recipeComments.controller";

const router = Router();

router.post("/my-votes", userOpinionsController.myVotes);
router.post("/vote", userOpinionsController.vote);
router.post("/comment", userOpinionsController.comment);
router.post("/create", userOpinionsController.createRecipeUserOpinion);
router.get("/:postId", userOpinionsController.getComments);

export const userOpinionRoutes = router;
