/* eslint-disable @typescript-eslint/no-explicit-any */
import httpStatus from "http-status";
import mongoose from "mongoose";
import AppError from "../../../error/appError";
import { User } from "../../User/user.model";
import { Society } from "../Society/society.model";
import { ISocietyMember } from "./societyMember.interface";
import { SocietyMember } from "./societyMember.model";

const createSocietyMemberIntoDB = async (payload: ISocietyMember) => {
  const isUserExist = await User.isUserExistById(payload.userId);
  const society: any = mongoose.isValidObjectId(payload.societyId as any)
    ? await Society.findById(payload.societyId)
    : null;

  if (!isUserExist) {
    throw new AppError(httpStatus.UNAUTHORIZED, "User does not exist!!");
  }
  if (!society || society.isBlocked || society.isDeleted) {
    throw new AppError(httpStatus.NOT_FOUND, "Society does not exist!!");
  }

  const existing = await SocietyMember.findOne({
    userId: payload.userId,
    societyId: payload.societyId,
  });
  // Joining twice is a no-op success, not an error.
  if (existing) return existing;

  const isAdmin = String(society.admin) === String(payload.userId);
  if (society.privacyType === "Private" && !isAdmin) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      "This is a private society — joining is by invitation only"
    );
  }

  return SocietyMember.create({
    userId: payload.userId,
    societyId: payload.societyId,
    role: isAdmin ? "Admin" : "Member",
  });
};

// * get all users by a original userId
const getMemberByIdFromDB = async (userId: string) => {
  if (!mongoose.isValidObjectId(userId)) return [];
  const result = await SocietyMember.find({ userId })
    .populate({
      path: "societyId",
      match: { isBlocked: { $ne: true }, isDeleted: { $ne: true } },
    })
    .lean();

  return result.filter((m: any) => m.societyId);
};

// * get current login society single user
const getCurrentSocietyMemberByUserIdFromDB = async (queries: any) => {
  const { userId, societyId } = queries ?? {};
  if (
    !mongoose.isValidObjectId(userId) ||
    !mongoose.isValidObjectId(societyId)
  ) {
    return null;
  }
  const society: any = await Society.findById(societyId);
  if (!society) return null;

  let result = await SocietyMember.findOne({ userId, societyId }).populate(
    "userId",
    "username profilePicture isPremium"
  );

  // Societies created before admin member records existed: the admin is
  // a member implicitly — materialize the record so post/comment/vote work.
  if (!result && String(society.admin) === String(userId)) {
    result = await SocietyMember.findOneAndUpdate(
      { userId, societyId },
      { $set: { role: "Admin" } },
      { upsert: true, new: true }
    ).populate("userId", "username profilePicture isPremium");
  }

  return result;
};

// * Get all members for a single society (private: members/admin only)
const getSingleSocietyMembersBySocietyIdFromDB = async (
  societyId: string,
  actor?: any
) => {
  if (!mongoose.isValidObjectId(societyId)) return [];
  const society: any = await Society.findById(societyId);
  if (!society || society.isBlocked || society.isDeleted) {
    if (actor?.role !== "admin") return [];
  }
  if (society?.privacyType === "Private" && actor?.role !== "admin") {
    const actorId = actor?._id ?? actor?.id;
    const isAdmin = actorId && String(society.admin) === String(actorId);
    const isMember =
      actorId &&
      (await SocietyMember.exists({ societyId, userId: actorId }));
    if (!isAdmin && !isMember) {
      throw new AppError(
        httpStatus.FORBIDDEN,
        "This society is private — members are only visible to members"
      );
    }
  }

  return SocietyMember.find({ societyId }).populate(
    "userId",
    "username profilePicture isPremium"
  );
};

export const societyMemberService = {
  createSocietyMemberIntoDB,
  getMemberByIdFromDB,
  getSingleSocietyMembersBySocietyIdFromDB,
  getCurrentSocietyMemberByUserIdFromDB,
};
