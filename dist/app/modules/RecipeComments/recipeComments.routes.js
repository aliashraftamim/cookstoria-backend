"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.userOpinionRoutes = void 0;
const express_1 = require("express");
const auth_1 = __importDefault(require("../../middleware/auth"));
const recipeComments_controller_1 = require("./recipeComments.controller");
const router = (0, express_1.Router)();
// Writes require a verified login; the user comes from the token.
router.post("/my-votes", (0, auth_1.default)(), recipeComments_controller_1.userOpinionsController.myVotes);
router.post("/repost", (0, auth_1.default)(), recipeComments_controller_1.userOpinionsController.repost);
router.post("/vote", (0, auth_1.default)(), recipeComments_controller_1.userOpinionsController.vote);
router.post("/comment", (0, auth_1.default)(), recipeComments_controller_1.userOpinionsController.comment);
router.post("/create", (0, auth_1.default)(), recipeComments_controller_1.userOpinionsController.createRecipeUserOpinion);
router.post("/comments", (0, auth_1.default)(), recipeComments_controller_1.userOpinionsController.addComment);
router.patch("/comments/:id", (0, auth_1.default)(), recipeComments_controller_1.userOpinionsController.editComment);
router.delete("/comments/:id", (0, auth_1.default)(), recipeComments_controller_1.userOpinionsController.deleteComment);
router.get("/comments/:postId", recipeComments_controller_1.userOpinionsController.listComments);
router.get("/:postId", recipeComments_controller_1.userOpinionsController.getComments);
exports.userOpinionRoutes = router;
