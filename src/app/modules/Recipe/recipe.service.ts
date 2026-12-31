/* eslint-disable @typescript-eslint/no-explicit-any */
import httpStatus from "http-status";
import AppError from "../../error/appError";
import { User } from "../User/user.model";
import { IRecipe } from "./recipe.interface";
import { Comment } from "../RecipeComments/comment.model";
import { Repost } from "../RecipeComments/repost.model";
import { Recipe } from "./recipe.model";

const createRecipeIntoDB = async (payload: IRecipe, image: any) => {
  const recipeData = {
    ...payload,
    imageUrl: image,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const isUserExist = await User.isUserExistById(payload.user as any);
  if (!isUserExist) {
    throw new AppError(httpStatus.UNAUTHORIZED, "User does not exist!!");
  }

  const res = await Recipe.create(recipeData);
  return res;
};

const updateRecipeIntoDB = async (
  rId: string,
  payload: Partial<IRecipe>,
  image?: any
) => {
  const isUserExist = await User.isUserExistById(payload.user as any);
  if (!isUserExist) {
    throw new AppError(httpStatus.UNAUTHORIZED, "User does not exist!!");
  }

  const recipeData = {
    ...payload,
    ...(image && { imageUrl: image }),
    updatedAt: new Date(),
  };

  // Find and update the recipe
  const updatedRecipe = await Recipe.findByIdAndUpdate(rId, recipeData, {
    new: true,
    runValidators: true,
  });

  if (!updatedRecipe) {
    throw new AppError(httpStatus.NOT_FOUND, "Recipe not found");
  }

  return updatedRecipe;
};

const deleteRecipeIntoDB = async (id: string) => {
  const res = await Recipe.findByIdAndUpdate(
    id,
    { isDeleted: true },
    { new: true, runValidators: true, upsert: true }
  );

  return res;
};

const updateRecipePartialInfo = async (id: string, query: any) => {
  const isRecipeExist: any = await Recipe.findById(id);

  if (!isRecipeExist) {
    throw new AppError(httpStatus.NOT_FOUND, "Recipe not found!!");
  }

  const res = await Recipe.findByIdAndUpdate(id, query, {
    new: true,
    runValidators: true,
    upsert: true,
  });
  return res;
};

// Warm-instance cache: the public feed changes rarely, 20s is plenty.
const feedCache = new Map<string, { at: number; data: any }>();

const getRecipeFromDB = async (query: Record<string, unknown>) => {
  const cacheKey = JSON.stringify(query);
  const hit = feedCache.get(cacheKey);
  if (hit && Date.now() - hit.at < 5_000) return hit.data;

  const filter: any = { ...query };
  ["searchTerm", "sort", "limit", "page", "fields"].forEach(
    (f) => delete filter[f]
  );
  // Query-string booleans arrive as strings; Mongoose casts known paths,
  // but be explicit for the two flags the feed always sends.
  if (filter.isDeleted !== undefined)
    filter.isDeleted = filter.isDeleted === "true" || filter.isDeleted === true;

  const searchTerm = (query?.searchTerm as string) || "";
  const condition: any = { ...filter };
  if (searchTerm) {
    condition.$or = ["title", "ingredients", "tags"].map((field) => ({
      [field]: { $regex: searchTerm, $options: "i" },
    }));
  }

  const limit = Number(query?.limit) || 0;
  const page = Number(query?.page) || 1;
  const fields = query?.fields
    ? (query.fields as string).split(",").join(" ")
    : "-__v";

  const [recipes, dataLength, premiumRecipe] = await Promise.all([
    Recipe.find(condition)
      .sort((query?.sort as string) || "-upVote")
      .skip((page - 1) * limit)
      .limit(limit)
      .select(fields)
      .populate("user", "username profilePicture email isPremium")
      .lean(),
    Recipe.countDocuments(condition),
    Recipe.countDocuments({ isPremium: true }),
  ]);

  // Attach comment counts + rating defaults so cards render complete
  // without any extra per-card request.
  const ids = recipes.map((r: any) => String(r._id));
  const counts = await Comment.aggregate([
    { $match: { postId: { $in: ids } } },
    { $group: { _id: "$postId", n: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((c: any) => [c._id, c.n]));
  const repostCounts = await Repost.aggregate([
    { $match: { postId: { $in: ids } } },
    { $group: { _id: "$postId", n: { $sum: 1 } } },
  ]);
  const repostMap = new Map(repostCounts.map((c: any) => [c._id, c.n]));
  for (const r of recipes as any[]) {
    r.commentsCount = countMap.get(String(r._id)) ?? 0;
    r.repostsCount = repostMap.get(String(r._id)) ?? 0;
    r.upVote = r.upVote ?? 0;
    r.downVote = r.downVote ?? 0;
    r.averageRating = r.averageRating ?? 0;
    r.ratingsCount = r.ratingsCount ?? 0;
  }

  const data = { recipes, dataLength, premiumRecipe };
  feedCache.set(cacheKey, { at: Date.now(), data });
  return data;
};

export const recipeService = {
  getRecipeFromDB,
  updateRecipeIntoDB,
  createRecipeIntoDB,
  deleteRecipeIntoDB,
  updateRecipePartialInfo,
};
