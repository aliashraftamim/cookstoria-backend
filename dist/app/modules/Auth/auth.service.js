"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.authServices = void 0;
/* eslint-disable @typescript-eslint/no-explicit-any */
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const crypto_1 = __importDefault(require("crypto"));
const http_status_1 = __importDefault(require("http-status"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const config_1 = __importDefault(require("../../config"));
const appError_1 = __importDefault(require("../../error/appError"));
const user_model_1 = require("../User/user.model");
const auth_utils_1 = require("./auth.utils");
const loginUser = (payload) => __awaiter(void 0, void 0, void 0, function* () {
    const user = yield user_model_1.User.isUserExistByEmail(String(payload.email || "").toLowerCase().trim());
    if (!user) {
        // Generic message: do not reveal whether the email exists.
        throw new appError_1.default(http_status_1.default.UNAUTHORIZED, "Invalid email or password");
    }
    const isDeleted = user === null || user === void 0 ? void 0 : user.isDeleted;
    if (isDeleted) {
        throw new appError_1.default(http_status_1.default.UNAUTHORIZED, "User is deleted!");
    }
    const userStatus = user === null || user === void 0 ? void 0 : user.status;
    if (userStatus === "blocked") {
        throw new appError_1.default(http_status_1.default.UNAUTHORIZED, "User is blocked!!");
    }
    if (!(yield (0, auth_utils_1.isPasswordMatched)(payload.password, user.password))) {
        throw new appError_1.default(http_status_1.default.UNAUTHORIZED, "Invalid email or password");
    }
    const jwtPayload = {
        name: user.username,
        email: user.email,
        role: user.role,
        id: user._id,
        photo: user.profilePicture,
        isPremium: user.isPremium,
        paymentStatus: user.paymentStatus,
    };
    const accessToken = (0, auth_utils_1.createToken)(jwtPayload, config_1.default.jwt_access_secret, config_1.default.jwt_access_expire_in);
    const refreshToken = (0, auth_utils_1.createToken)(jwtPayload, config_1.default.jwt_refresh_secret, config_1.default.jwt_refresh_expire_in);
    return {
        accessToken,
        refreshToken,
        needsPasswordChange: user === null || user === void 0 ? void 0 : user.needsPasswordChange,
    };
});
const changePasswordIntoDB = (userId, payload) => __awaiter(void 0, void 0, void 0, function* () {
    const user = yield user_model_1.User.isUserExistById(userId);
    if (!user) {
        throw new appError_1.default(http_status_1.default.NOT_FOUND, "This user is not found !");
    }
    const isDeleted = user === null || user === void 0 ? void 0 : user.isDeleted;
    if (isDeleted) {
        throw new appError_1.default(http_status_1.default.UNAUTHORIZED, "This user is deleted !");
    }
    const userStatus = user === null || user === void 0 ? void 0 : user.status;
    if (userStatus === "blocked") {
        throw new appError_1.default(http_status_1.default.UNAUTHORIZED, "This user is blocked ! !");
    }
    if (!(yield (0, auth_utils_1.isPasswordMatched)(payload.oldPassword, user.password))) {
        throw new appError_1.default(http_status_1.default.UNAUTHORIZED, "Don't match password!!");
    }
    //hash new password
    const newHashedPassword = yield bcryptjs_1.default.hash(payload.newPassword, Number(config_1.default.bcrypt_salt));
    yield user_model_1.User.findByIdAndUpdate(userId, {
        password: newHashedPassword,
        needsPasswordChange: false,
        passwordChangedAt: new Date(),
    });
    return null;
});
/**
 * Forgot password: issue a one-time reset token (stored hashed, 30 min).
 * The token is emailed when SMTP is configured; the response is always
 * generic so it never reveals whether an account exists. A password can
 * only be reset by presenting the token — never by email alone.
 */
const requestPasswordReset = (email) => __awaiter(void 0, void 0, void 0, function* () {
    const user = yield user_model_1.User.findOne({
        email: String(email || "").toLowerCase().trim(),
        isDeleted: false,
    });
    if (user) {
        const token = crypto_1.default.randomBytes(32).toString("hex");
        user.passwordResetToken = crypto_1.default
            .createHash("sha256")
            .update(token)
            .digest("hex");
        user.passwordResetExpires = new Date(Date.now() + 30 * 60 * 1000);
        yield user_model_1.User.findByIdAndUpdate(user._id, {
            passwordResetToken: user.passwordResetToken,
            passwordResetExpires: user.passwordResetExpires,
        });
        // TODO: email `token` reset link when SMTP env vars are configured.
        console.log(`Password reset requested for ${user.email}`);
    }
    return null;
});
const resetPasswordWithToken = (payload) => __awaiter(void 0, void 0, void 0, function* () {
    if (!(payload === null || payload === void 0 ? void 0 : payload.token) || !(payload === null || payload === void 0 ? void 0 : payload.newPassword) || payload.newPassword.length < 6) {
        throw new appError_1.default(http_status_1.default.BAD_REQUEST, "Invalid reset request");
    }
    const hashed = crypto_1.default.createHash("sha256").update(payload.token).digest("hex");
    const user = yield user_model_1.User.findOne({
        passwordResetToken: hashed,
        passwordResetExpires: { $gt: new Date() },
        isDeleted: false,
    }).select("+passwordResetToken +passwordResetExpires");
    if (!user) {
        throw new appError_1.default(http_status_1.default.BAD_REQUEST, "Reset link is invalid or expired");
    }
    const newHashedPassword = yield bcryptjs_1.default.hash(payload.newPassword, Number(config_1.default.bcrypt_salt));
    yield user_model_1.User.findByIdAndUpdate(user._id, {
        password: newHashedPassword,
        needsPasswordChange: false,
        passwordChangedAt: new Date(),
        passwordResetToken: null,
        passwordResetExpires: null,
    });
    return null;
});
const refreshTokenToAccessToken = (token) => __awaiter(void 0, void 0, void 0, function* () {
    const decoded = jsonwebtoken_1.default.verify(token, config_1.default.jwt_refresh_secret);
    const { email, iat } = decoded;
    const user = yield user_model_1.User.isUserExistByEmail(email);
    if (!user) {
        throw new appError_1.default(http_status_1.default.UNAUTHORIZED, "User not found!");
    }
    if (user.passwordChangedAt &&
        iat &&
        iat * 1000 < new Date(user.passwordChangedAt).getTime()) {
        throw new appError_1.default(http_status_1.default.UNAUTHORIZED, "Session expired, login again");
    }
    const jwtPayload = {
        name: user.username,
        email: user.email,
        role: user.role,
        id: user._id,
        photo: user.profilePicture,
        isPremium: user.isPremium,
        paymentStatus: user.paymentStatus,
    };
    const accessToken = (0, auth_utils_1.createToken)(jwtPayload, config_1.default.jwt_access_secret, config_1.default.jwt_access_expire_in);
    return {
        accessToken,
    };
});
const getAllUsersFromDB = () => __awaiter(void 0, void 0, void 0, function* () {
    const safe = "username email profilePicture isPremium role status createdAt";
    const user = yield user_model_1.User.find({ role: "user", isDeleted: false }).select(safe);
    const premiumUser = yield user_model_1.User.find({
        role: "user",
        isPremium: true,
        isDeleted: false,
    }).select(safe);
    return {
        user,
        premiumUser,
        premiumUserLength: premiumUser.length,
        dataLength: user.length,
    };
});
const getSingleUserFromDB = (id) => __awaiter(void 0, void 0, void 0, function* () {
    const user = yield user_model_1.User.findById(id).select("username email profilePicture isPremium role status paymentStatus");
    return user;
});
const getAllAdminFromDB = () => __awaiter(void 0, void 0, void 0, function* () {
    const res = yield user_model_1.User.find({ role: "admin", isDeleted: false }).select("username email profilePicture isPremium role status");
    return res;
});
exports.authServices = {
    getAllUsersFromDB,
    getAllAdminFromDB,
    getSingleUserFromDB,
    loginUser,
    changePasswordIntoDB,
    requestPasswordReset,
    resetPasswordWithToken,
    refreshTokenToAccessToken,
};
