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
exports.userOpinionsController = void 0;
const catchAsync_1 = __importDefault(require("../../utils/catchAsync"));
const recipeComments_service_1 = require("./recipeComments.service");
const vote = (0, catchAsync_1.default)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const { postId, userId, vote: v } = (_a = req.body) !== null && _a !== void 0 ? _a : {};
    const result = yield recipeComments_service_1.userOpinionsServices.toggleVote(postId, userId, v === -1 ? -1 : 1);
    res.status(200).json({ success: true, message: "Vote updated", data: result });
}));
const comment = (0, catchAsync_1.default)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _b;
    const { postId, userId, comments } = (_b = req.body) !== null && _b !== void 0 ? _b : {};
    const result = yield recipeComments_service_1.userOpinionsServices.setComment(postId, userId, comments);
    res.status(200).json({ success: true, message: "Comment saved", data: result });
}));
const createRecipeUserOpinion = (0, catchAsync_1.default)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const result = yield recipeComments_service_1.userOpinionsServices.createCommentUpDownVoteAndRatingsIntoDB(req.body);
    res.status(200).json({
        success: true,
        message: "Recipe status successfully updated!",
        data: result,
    });
}));
const removeUserOpinions = (0, catchAsync_1.default)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const result = yield recipeComments_service_1.userOpinionsServices.removeUserOpinionsFromRecipeIntoDB({
        postId: req.query.postId,
        userId: req.query.userId,
    });
    res.status(200).json({
        success: true,
        message: "Recipe status successfully updated!",
        data: result,
    });
}));
const getComments = (0, catchAsync_1.default)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const result = yield recipeComments_service_1.userOpinionsServices.getCommentsInfo(req.params.postId, req.query.userId);
    if (!req.query.userId) {
        res.setHeader("Cache-Control", "public, s-maxage=30, stale-while-revalidate=120");
    }
    res.status(200).json({
        success: true,
        message: "Recipe comments successfully retrieved!",
        data: result,
    });
}));
const myVotes = (0, catchAsync_1.default)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _c;
    const { userId, postIds } = (_c = req.body) !== null && _c !== void 0 ? _c : {};
    const result = yield recipeComments_service_1.userOpinionsServices.getMyVotes(userId, postIds);
    res.status(200).json({ success: true, message: "My votes", data: result });
}));
exports.userOpinionsController = {
    myVotes,
    vote,
    comment,
    createRecipeUserOpinion,
    removeUserOpinions,
    getComments,
};
