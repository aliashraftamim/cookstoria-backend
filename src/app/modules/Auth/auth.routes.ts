import express from "express";

import auth from "../../middleware/auth";
import validateRequest from "../../middleware/validateRequest";
import { authControllers } from "./auth.controller";
import { AuthValidation } from "./auth.validation";

const router = express.Router();

// Simple in-memory login throttle: 10 attempts / 15 min per IP+email.
const attempts = new Map<string, { count: number; resetAt: number }>();
const loginThrottle = (req: any, res: any, next: any) => {
  const key = `${req.ip}:${String(req.body?.email || "").toLowerCase()}`;
  const now = Date.now();
  const entry = attempts.get(key);
  if (entry && entry.resetAt > now && entry.count >= 10) {
    return res.status(429).json({
      success: false,
      message: "Too many login attempts, try again later",
    });
  }
  if (!entry || entry.resetAt <= now) {
    attempts.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
  } else {
    entry.count += 1;
  }
  next();
};

router.post(
  "/login-user",
  loginThrottle,
  validateRequest(AuthValidation.loginValidationSchema),
  authControllers.loginUser
);

router.put("/change-password/:id", auth(), authControllers.userPasswordChange);
router.post("/generate-new-password", authControllers.forgatPassword);
router.post("/reset-password", authControllers.resetPassword);
router.post("/refresh-token", authControllers.refreshToken);
router.get("/user", authControllers.getAllUsers);
router.get("/user/:id", authControllers.getSingleUserById);
router.get("/admin", auth("admin"), authControllers.getAllAdmin);

export const authRoutes = router;
