import httpStatus from "http-status";
import AppError from "../../error/appError";
import { TUser } from "./user.interface";
import { User } from "./user.model";

const createNewUserIntoDB = async (payload: TUser) => {
  const email = String(payload.email || "").toLowerCase().trim();
  const isUserExist = await User.findOne({ email });
  if (isUserExist) {
    throw new AppError(httpStatus.BAD_REQUEST, "User already exist !");
  }
  // Public registration must never grant privileges.
  const result = await User.create({
    username: payload.username,
    email,
    password: payload.password,
    profilePicture: payload.profilePicture,
    role: "user",
    isPremium: false,
    paymentStatus: { success: false, amount: 0 },
  });
  return result;
};

/**
 * Authenticated update with ownership + field allowlists:
 * - Admin: may block/unblock/delete/restore and manage premium.
 * - Own account: profile fields, plus premium upgrade only when a payment
 *   transaction id is supplied (Stripe verification pending server key).
 * - Role and password can never change here.
 */
const updateUserIntoDb = async (actor: any, userId: string, payload: any) => {
  const target = await User.findById(userId);
  if (!target) throw new AppError(httpStatus.NOT_FOUND, "User not found!");
  const isAdmin = actor.role === "admin";
  const isSelf = String(actor._id) === String(userId);
  if (!isAdmin && !isSelf) {
    throw new AppError(httpStatus.FORBIDDEN, "You can only update your own account");
  }
  const allowed: any = {};
  for (const f of ["username", "profilePicture"]) {
    if (payload[f] !== undefined) allowed[f] = payload[f];
  }
  if (isAdmin) {
    for (const f of ["status", "isDeleted", "isPremium", "paymentStatus"]) {
      if (payload[f] !== undefined) allowed[f] = payload[f];
    }
  } else if (
    payload.isPremium === true &&
    payload.paymentStatus?.success &&
    payload.paymentStatus?.transaction
  ) {
    allowed.isPremium = true;
    allowed.paymentStatus = payload.paymentStatus;
  }
  return User.findByIdAndUpdate(userId, { $set: allowed }, { new: true, runValidators: true });
};

const updateUserProfileIntoDb = async (actor: any, userId: string, payload: any) => {
  if (String(actor._id) !== String(userId) && actor.role !== "admin") {
    throw new AppError(httpStatus.FORBIDDEN, "You can only update your own profile");
  }
  const allowed: any = {};
  for (const f of ["username", "profilePicture"]) {
    if (payload[f] !== undefined) allowed[f] = payload[f];
  }
  const result = await User.findByIdAndUpdate(
    userId,
    { $set: allowed },
    { new: true, runValidators: true }
  );
  if (!result) throw new AppError(httpStatus.NOT_FOUND, "User not found!");
  return result;
};

export const userServices = {
  createNewUserIntoDB,
  updateUserIntoDb,
  updateUserProfileIntoDb,
};
