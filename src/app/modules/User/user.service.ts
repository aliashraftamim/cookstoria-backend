import httpStatus from "http-status";
import AppError from "../../error/appError";
import { TUser } from "./user.interface";
import { User } from "./user.model";

const createNewUserIntoDB = async (payload: TUser) => {
  const isUserExist = await User.isUserExistByEmail(payload.email);

  if (isUserExist) {
    throw new AppError(httpStatus.BAD_REQUEST, "User already exist !");
  }

  // Public registration must never grant privileges: ignore any role,
  // premium flag or payment status sent by the client. Admins are created
  // directly in the database (see scripts/seed-admin.js).
  const result = await User.create({
    ...payload,
    role: "user",
    isPremium: false,
    paymentStatus: { success: false, amount: 0 },
  });

  return result;
};

const updateUserIntoDb = async (userId: string, payload: Partial<TUser>) => {
  const isUserExist = await User.findById(userId as string);
  if (!isUserExist) {
    throw new AppError(httpStatus.UNAUTHORIZED, "User not found!");
  }

  // Role changes must never happen through the public update endpoint;
  // admins are created/promoted directly in the database.
  const { role: _ignoredRole, ...safePayload } = payload;

  const result = await User.findByIdAndUpdate(
    userId,
    { $set: safePayload },
    { new: true, runValidators: true }
  );

  return result;
};

const updateUserProfileIntoDb = async (
  userId: string,
  payload: Partial<TUser>
) => {
  const isUserExist = await User.findById(userId as string);
  if (!isUserExist) {
    throw new AppError(httpStatus.UNAUTHORIZED, "User not found!");
  }

  const { role: _ignoredRole, ...safePayload } = payload;

  const result = await User.findByIdAndUpdate(userId, safePayload, {
    new: true,
    runValidators: true,
  });

  return result;
};

export const userServices = {
  createNewUserIntoDB,
  updateUserIntoDb,
  updateUserProfileIntoDb,
};
