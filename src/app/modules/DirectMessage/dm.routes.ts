import { Router } from "express";
import auth from "../../middleware/auth";
import { dmController } from "./dm.controller";

const router = Router();
router.get("/conversations", auth(), dmController.conversations);
router.get("/:userId/messages", auth(), dmController.list);
router.post("/:userId/messages", auth(), dmController.send);

export const dmRoutes = router;
