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
/** The acting user always comes from the verified JWT, never the body. */
const uid = (req) => String(req.user._id);
const vote = (0, catchAsync_1.default)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const { postId, vote: v } = (_a = req.body) !== null && _a !== void 0 ? _a : {};
    const result = yield recipeComments_service_1.userOpinionsServices.toggleVote(postId, uid(req), v === -1 ? -1 : 1);
    res.status(200).json({ success: true, message: "Vote updated", data: result });
}));
const comment = (0, catchAsync_1.default)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _b;
    const { postId, comments, text } = (_b = req.body) !== null && _b !== void 0 ? _b : {};
    const result = yield recipeComments_service_1.userOpinionsServices.addComment(postId, uid(req), text !== null && text !== void 0 ? text : comments);
    res.status(200).json({ success: true, message: "Comment saved", data: result });
}));
const listComments = (0, catchAsync_1.default)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const result = yield recipeComments_service_1.userOpinionsServices.listComments(req.params.postId, Number(req.query.limit) || 20, req.query.before);
    res.status(200).json({ success: true, message: "Comments", data: result });
}));
const addComment = (0, catchAsync_1.default)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _c;
    const { postId, text } = (_c = req.body) !== null && _c !== void 0 ? _c : {};
    const result = yield recipeComments_service_1.userOpinionsServices.addComment(postId, uid(req), text);
    res.status(201).json({ success: true, message: "Comment added", data: result });
}));
const editComment = (0, catchAsync_1.default)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _d;
    const result = yield recipeComments_service_1.userOpinionsServices.editComment(req.params.id, req.user, (_d = req.body) === null || _d === void 0 ? void 0 : _d.text);
    res.status(200).json({ success: true, message: "Comment updated", data: result });
}));
const deleteComment = (0, catchAsync_1.default)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const result = yield recipeComments_service_1.userOpinionsServices.deleteComment(req.params.id, req.user);
    res.status(200).json({ success: true, message: "Comment deleted", data: result });
}));
const createRecipeUserOpinion = (0, catchAsync_1.default)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const result = yield recipeComments_service_1.userOpinionsServices.createCommentUpDownVoteAndRatingsIntoDB(Object.assign(Object.assign({}, req.body), { userId: uid(req) }));
    res.status(200).json({ success: true, message: "Recipe status successfully updated!", data: result });
}));
const getComments = (0, catchAsync_1.default)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const result = yield recipeComments_service_1.userOpinionsServices.getCommentsInfo(req.params.postId, req.query.userId);
    if (!req.query.userId) {
        res.setHeader("Cache-Control", "public, s-maxage=30, stale-while-revalidate=120");
    }
    res.status(200).json({ success: true, message: "Recipe comments successfully retrieved!", data: result });
}));
const myVotes = (0, catchAsync_1.default)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _e, _f;
    const [votes, reposts] = yield Promise.all([
        recipeComments_service_1.userOpinionsServices.getMyVotes(uid(req), (_e = req.body) === null || _e === void 0 ? void 0 : _e.postIds),
        recipeComments_service_1.userOpinionsServices.getMyReposts(uid(req), (_f = req.body) === null || _f === void 0 ? void 0 : _f.postIds),
    ]);
    res.status(200).json({ success: true, message: "My votes", data: { votes, reposts } });
}));
const repost = (0, catchAsync_1.default)((req, res) => __awaiter(void 0, void 0, void 0, function* () {
    var _g;
    const result = yield recipeComments_service_1.userOpinionsServices.toggleRepost((_g = req.body) === null || _g === void 0 ? void 0 : _g.postId, uid(req));
    res.status(200).json({ success: true, message: "Repost updated", data: result });
}));
exports.userOpinionsController = {
    myVotes, repost, vote, comment, listComments, addComment, editComment, deleteComment,
    createRecipeUserOpinion, getComments,
};
