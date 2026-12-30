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
exports.userServices = void 0;
const http_status_1 = __importDefault(require("http-status"));
const appError_1 = __importDefault(require("../../error/appError"));
const user_model_1 = require("./user.model");
const createNewUserIntoDB = (payload) => __awaiter(void 0, void 0, void 0, function* () {
    const isUserExist = yield user_model_1.User.isUserExistByEmail(payload.email);
    if (isUserExist) {
        throw new appError_1.default(http_status_1.default.BAD_REQUEST, "User already exist !");
    }
    // Public registration must never grant privileges: ignore any role,
    // premium flag or payment status sent by the client. Admins are created
    // directly in the database (see scripts/seed-admin.js).
    const result = yield user_model_1.User.create(Object.assign(Object.assign({}, payload), { role: "user", isPremium: false, paymentStatus: { success: false, amount: 0 } }));
    return result;
});
const updateUserIntoDb = (userId, payload) => __awaiter(void 0, void 0, void 0, function* () {
    const isUserExist = yield user_model_1.User.findById(userId);
    if (!isUserExist) {
        throw new appError_1.default(http_status_1.default.UNAUTHORIZED, "User not found!");
    }
    const result = yield user_model_1.User.findByIdAndUpdate(userId, { $set: payload }, { new: true, runValidators: true });
    return result;
});
const updateUserProfileIntoDb = (userId, payload) => __awaiter(void 0, void 0, void 0, function* () {
    const isUserExist = yield user_model_1.User.findById(userId);
    if (!isUserExist) {
        throw new appError_1.default(http_status_1.default.UNAUTHORIZED, "User not found!");
    }
    const result = yield user_model_1.User.findByIdAndUpdate(userId, payload, {
        new: true,
        runValidators: true,
    });
    return result;
});
exports.userServices = {
    createNewUserIntoDB,
    updateUserIntoDb,
    updateUserProfileIntoDb,
};
