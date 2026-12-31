"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.authRoutes = void 0;
const express_1 = __importDefault(require("express"));
const auth_1 = __importDefault(require("../../middleware/auth"));
const validateRequest_1 = __importDefault(require("../../middleware/validateRequest"));
const auth_controller_1 = require("./auth.controller");
const auth_validation_1 = require("./auth.validation");
const router = express_1.default.Router();
// Simple in-memory login throttle: 10 attempts / 15 min per IP+email.
const attempts = new Map();
const loginThrottle = (req, res, next) => {
    var _a;
    const key = `${req.ip}:${String(((_a = req.body) === null || _a === void 0 ? void 0 : _a.email) || "").toLowerCase()}`;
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
    }
    else {
        entry.count += 1;
    }
    next();
};
router.post("/login-user", loginThrottle, (0, validateRequest_1.default)(auth_validation_1.AuthValidation.loginValidationSchema), auth_controller_1.authControllers.loginUser);
router.put("/change-password/:id", (0, auth_1.default)(), auth_controller_1.authControllers.userPasswordChange);
router.post("/generate-new-password", auth_controller_1.authControllers.forgatPassword);
router.post("/reset-password", auth_controller_1.authControllers.resetPassword);
router.post("/refresh-token", auth_controller_1.authControllers.refreshToken);
router.get("/user", auth_controller_1.authControllers.getAllUsers);
router.get("/user/:id", auth_controller_1.authControllers.getSingleUserById);
router.get("/admin", (0, auth_1.default)("admin"), auth_controller_1.authControllers.getAllAdmin);
exports.authRoutes = router;
