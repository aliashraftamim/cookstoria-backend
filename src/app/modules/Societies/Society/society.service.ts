/* eslint-disable @typescript-eslint/no-explicit-any */
import httpStatus from "http-status";
import mongoose from "mongoose";
import AppError from "../../../error/appError";
import { User } from "../../User/user.model";
import { SocietyMember } from "../SocietyMember/societyMember.model";
import { ISociety } from "./society.interface";
import { Society } from "./society.model";

/** Attach memberCount to lean society docs in one aggregate query. */
const withMemberCounts = async (societies: any[]) => {
  if (!societies.length) return societies;
  const counts = await SocietyMember.aggregate([
    {
      $match: {
        societyId: { $in: societies.map((s) => s._id) },
      },
    },
    { $group: { _id: "$societyId", n: { $sum: 1 } } },
  ]);
  const map = new Map(counts.map((c: any) => [String(c._id), c.n]));
  for (const s of societies) s.memberCount = map.get(String(s._id)) ?? 0;
  return societies;
};

const createSocietyIntoDB = async (payload: ISociety, image: any) => {
  const isUserExist = await User.isUserExistById(payload?.admin);

  if (!isUserExist) {
    throw new AppError(httpStatus.UNAUTHORIZED, "User does not exist!");
  }
  if (!payload?.societyName?.trim() || !payload?.description?.trim()) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "Society name and description are required"
    );
  }

  const result = await Society.create({
    ...payload,
    societyName: payload.societyName.trim(),
    description: payload.description.trim(),
    privacyType: payload.privacyType === "Private" ? "Private" : "Public",
    coverImage: image || (payload as any).coverImage,
  });

  // The creator is a member (Admin) from day one — without this record
  // they could not post/comment/vote in their own society. Idempotent.
  await SocietyMember.findOneAndUpdate(
    { societyId: result._id, userId: payload.admin },
    { $set: { role: "Admin" } },
    { upsert: true, new: true }
  );

  return result;
};

const getSocietyForConnectFromDB = async (userId: string) => {
  const connected = mongoose.isValidObjectId(userId)
    ? await SocietyMember.find({ userId }).select("societyId").lean()
    : [];
  const societyIds = connected.map((member: any) => member.societyId);

  const filter: any = {
    _id: { $nin: societyIds },
    isBlocked: { $ne: true },
    isDeleted: { $ne: true },
  };
  // Never suggest joining a society you already administer.
  if (mongoose.isValidObjectId(userId)) filter.admin = { $ne: userId };

  const societies = await Society.find(filter)
    .populate("admin", "username profilePicture")
    .lean();

  return withMemberCounts(societies);
};

const getSingleSocietyFromDB = async (societyId: string, actor?: any) => {
  if (!mongoose.isValidObjectId(societyId)) return null;
  const society: any = await Society.findById(societyId)
    .populate("admin", "username profilePicture isPremium")
    .lean();

  if (!society) return null;
  if (society.isBlocked || society.isDeleted) {
    const isPlatformAdmin = actor?.role === "admin";
    const isSocietyAdmin =
      actor && String(society.admin?._id ?? society.admin) === String(actor._id);
    if (!isPlatformAdmin && !isSocietyAdmin) return null;
  }
  const [withCount] = await withMemberCounts([society]);
  return withCount;
};

/**
 * Public list hides blocked/deleted societies. Platform admins may pass
 * includeAll=true (dashboard manage-society) to unblock/retrieve them.
 */
const getSocietyFromDB = async (query: any = {}, actor?: any) => {
  const includeAll =
    (query?.includeAll === "true" || query?.includeAll === true) &&
    actor?.role === "admin";
  const filter = includeAll
    ? {}
    : { isBlocked: { $ne: true }, isDeleted: { $ne: true } };

  const societies = await Society.find(filter)
    .populate("admin", "username profilePicture email")
    .lean();

  return withMemberCounts(societies);
};

const updateSocietyIntoDB = async (societyId: string, payload: any) => {
  const isSocietyExist = await Society.findById(societyId);
  if (!isSocietyExist) {
    throw new AppError(httpStatus.NOT_FOUND, "Society does not exist!");
  }

  // Allowlist + never overwrite with blanks.
  const allowed: any = {};
  for (const field of [
    "societyName",
    "description",
    "coverImage",
    "privacyType",
    "isBlocked",
    "isDeleted",
  ]) {
    const value = payload?.[field];
    if (value === undefined) continue;
    if (typeof value === "string" && value.trim() === "") continue;
    allowed[field] = typeof value === "string" ? value.trim() : value;
  }
  if (
    allowed.privacyType &&
    !["Public", "Private"].includes(allowed.privacyType)
  ) {
    throw new AppError(httpStatus.BAD_REQUEST, "Invalid privacy type");
  }

  const updatedSociety = await Society.findByIdAndUpdate(societyId, allowed, {
    new: true,
    runValidators: true,
  });

  if (!updatedSociety) {
    throw new AppError(httpStatus.NOT_FOUND, "Failed to update the society!");
  }

  return updatedSociety;
};

export const societyServices = {
  createSocietyIntoDB,
  getSocietyForConnectFromDB,
  getSingleSocietyFromDB,
  getSocietyFromDB,
  updateSocietyIntoDB,
};
