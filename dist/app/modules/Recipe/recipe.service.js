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
exports.recipeService = void 0;
/* eslint-disable @typescript-eslint/no-explicit-any */
const http_status_1 = __importDefault(require("http-status"));
const appError_1 = __importDefault(require("../../error/appError"));
const user_model_1 = require("../User/user.model");
const comment_model_1 = require("../RecipeComments/comment.model");
const repost_model_1 = require("../RecipeComments/repost.model");
const recipe_model_1 = require("./recipe.model");
const createRecipeIntoDB = (payload, image) => __awaiter(void 0, void 0, void 0, function* () {
    const recipeData = Object.assign(Object.assign({}, payload), { imageUrl: image, createdAt: new Date(), updatedAt: new Date() });
    const isUserExist = yield user_model_1.User.isUserExistById(payload.user);
    if (!isUserExist) {
        throw new appError_1.default(http_status_1.default.UNAUTHORIZED, "User does not exist!!");
    }
    const res = yield recipe_model_1.Recipe.create(recipeData);
    return res;
});
const updateRecipeIntoDB = (rId, payload, image) => __awaiter(void 0, void 0, void 0, function* () {
    const isUserExist = yield user_model_1.User.isUserExistById(payload.user);
    if (!isUserExist) {
        throw new appError_1.default(http_status_1.default.UNAUTHORIZED, "User does not exist!!");
    }
    const recipeData = Object.assign(Object.assign(Object.assign({}, payload), (image && { imageUrl: image })), { updatedAt: new Date() });
    // Find and update the recipe
    const updatedRecipe = yield recipe_model_1.Recipe.findByIdAndUpdate(rId, recipeData, {
        new: true,
        runValidators: true,
    });
    if (!updatedRecipe) {
        throw new appError_1.default(http_status_1.default.NOT_FOUND, "Recipe not found");
    }
    return updatedRecipe;
});
const deleteRecipeIntoDB = (id) => __awaiter(void 0, void 0, void 0, function* () {
    const res = yield recipe_model_1.Recipe.findByIdAndUpdate(id, { isDeleted: true }, { new: true, runValidators: true, upsert: true });
    return res;
});
const updateRecipePartialInfo = (id, query) => __awaiter(void 0, void 0, void 0, function* () {
    const isRecipeExist = yield recipe_model_1.Recipe.findById(id);
    if (!isRecipeExist) {
        throw new appError_1.default(http_status_1.default.NOT_FOUND, "Recipe not found!!");
    }
    const res = yield recipe_model_1.Recipe.findByIdAndUpdate(id, query, {
        new: true,
        runValidators: true,
        upsert: true,
    });
    return res;
});
// Warm-instance cache: the public feed changes rarely, 20s is plenty.
const feedCache = new Map();
const getRecipeFromDB = (query) => __awaiter(void 0, void 0, void 0, function* () {
    var _a, _b, _c, _d, _e, _f;
    const cacheKey = JSON.stringify(query);
    const hit = feedCache.get(cacheKey);
    if (hit && Date.now() - hit.at < 5000)
        return hit.data;
    const filter = Object.assign({}, query);
    ["searchTerm", "sort", "limit", "page", "fields"].forEach((f) => delete filter[f]);
    // Query-string booleans arrive as strings; Mongoose casts known paths,
    // but be explicit for the two flags the feed always sends.
    if (filter.isDeleted !== undefined)
        filter.isDeleted = filter.isDeleted === "true" || filter.isDeleted === true;
    const searchTerm = (query === null || query === void 0 ? void 0 : query.searchTerm) || "";
    const condition = Object.assign({}, filter);
    if (searchTerm) {
        condition.$or = ["title", "ingredients", "tags"].map((field) => ({
            [field]: { $regex: searchTerm, $options: "i" },
        }));
    }
    const limit = Number(query === null || query === void 0 ? void 0 : query.limit) || 0;
    const page = Number(query === null || query === void 0 ? void 0 : query.page) || 1;
    const fields = (query === null || query === void 0 ? void 0 : query.fields)
        ? query.fields.split(",").join(" ")
        : "-__v";
    const [recipes, dataLength, premiumRecipe] = yield Promise.all([
        recipe_model_1.Recipe.find(condition)
            .sort((query === null || query === void 0 ? void 0 : query.sort) || "-upVote")
            .skip((page - 1) * limit)
            .limit(limit)
            .select(fields)
            .populate("user", "username profilePicture email isPremium")
            .lean(),
        recipe_model_1.Recipe.countDocuments(condition),
        recipe_model_1.Recipe.countDocuments({ isPremium: true }),
    ]);
    // Attach comment counts + rating defaults so cards render complete
    // without any extra per-card request.
    const ids = recipes.map((r) => String(r._id));
    const counts = yield comment_model_1.Comment.aggregate([
        { $match: { postId: { $in: ids } } },
        { $group: { _id: "$postId", n: { $sum: 1 } } },
    ]);
    const countMap = new Map(counts.map((c) => [c._id, c.n]));
    const repostCounts = yield repost_model_1.Repost.aggregate([
        { $match: { postId: { $in: ids } } },
        { $group: { _id: "$postId", n: { $sum: 1 } } },
    ]);
    const repostMap = new Map(repostCounts.map((c) => [c._id, c.n]));
    for (const r of recipes) {
        r.commentsCount = (_a = countMap.get(String(r._id))) !== null && _a !== void 0 ? _a : 0;
        r.repostsCount = (_b = repostMap.get(String(r._id))) !== null && _b !== void 0 ? _b : 0;
        r.upVote = (_c = r.upVote) !== null && _c !== void 0 ? _c : 0;
        r.downVote = (_d = r.downVote) !== null && _d !== void 0 ? _d : 0;
        r.averageRating = (_e = r.averageRating) !== null && _e !== void 0 ? _e : 0;
        r.ratingsCount = (_f = r.ratingsCount) !== null && _f !== void 0 ? _f : 0;
    }
    const data = { recipes, dataLength, premiumRecipe };
    feedCache.set(cacheKey, { at: Date.now(), data });
    return data;
});
exports.recipeService = {
    getRecipeFromDB,
    updateRecipeIntoDB,
    createRecipeIntoDB,
    deleteRecipeIntoDB,
    updateRecipePartialInfo,
};
