import { Router } from "express";
import { multerUpload } from "../../../config/multer.config";
import auth, { optionalAuth } from "../../../middleware/auth";
import { parseBody } from "../../../middleware/parseBody";
import { societyController } from "./society.controller";

const router = Router();

router.post(
  "/create",
  multerUpload.single("image"),
  parseBody,
  societyController.createSociety
);
router.get("/society-for-connect/:id", societyController.getSocietyForConnect);
router.get("/", optionalAuth, societyController.getSociety);
router.get("/single/:id", optionalAuth, societyController.getSingleSociety);
// Dashboard-only mutation (block/delete/privacy/edit).
router.put("/update/:id", auth("admin"), societyController.updateSociety);

export const societyRoutes = router;
