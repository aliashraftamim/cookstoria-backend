import { Router } from "express";
import auth from "../../../middleware/auth";
import { chatController } from "./chat.controller";

const router = Router();
router.post("/:societyId/join", auth(), chatController.join);
router.get("/:societyId/messages", auth(), chatController.list);
router.post("/:societyId/messages", auth(), chatController.send);

export const chatRoutes = router;
