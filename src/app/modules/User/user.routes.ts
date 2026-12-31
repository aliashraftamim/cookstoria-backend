import { Router } from "express";
import auth from "../../middleware/auth";
import validateRequest from "../../middleware/validateRequest";
import { userController } from "./user.controller";
import { userValidations } from "./user.validation";

const router = Router();

router.post(
  "/create-user",
  validateRequest(userValidations.userCreateValidationSchema),
  userController.signupUser
);
// Admin-only: create a new admin or promote an existing account by email.
router.post("/create-admin", auth("admin"), userController.createAdmin);
router.put(
  "/update-user/:id",
  auth(),
  validateRequest(userValidations.userUpdateValidationSchema),
  userController.updateUserInfo
);
router.put(
  "/update-user-profile-info/:id",
  auth(),
  validateRequest(userValidations.userUpdateValidationSchema),
  userController.updateUserProfileInfo
);

export const userRoutes = router;
