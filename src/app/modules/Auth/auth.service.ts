/* eslint-disable @typescript-eslint/no-explicit-any */
import bcrypt from "bcryptjs";
import crypto from "crypto";
import httpStatus from "http-status";
import jwt, { JwtPayload } from "jsonwebtoken";
import config from "../../config";
import AppError from "../../error/appError";
import { User } from "../User/user.model";
import { TLoginUser } from "./auth.interface";
import { createToken, isPasswordMatched } from "./auth.utils";

const loginUser = async (payload: TLoginUser) => {
  const user = await User.isUserExistByEmail(
    String(payload.email || "").toLowerCase().trim()
  );
  if (!user) {
    // Generic message: do not reveal whether the email exists.
    throw new AppError(httpStatus.UNAUTHORIZED, "Invalid email or password");
  }

  const isDeleted = user?.isDeleted;

  if (isDeleted) {
    throw new AppError(httpStatus.UNAUTHORIZED, "User is deleted!");
  }

  const userStatus = user?.status;

  if (userStatus === "blocked") {
    throw new AppError(httpStatus.UNAUTHORIZED, "User is blocked!!");
  }

  if (!(await isPasswordMatched(payload.password, user.password))) {
    throw new AppError(httpStatus.UNAUTHORIZED, "Invalid email or password");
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
  const accessToken = createToken(
    jwtPayload,
    config.jwt_access_secret as string,
    config.jwt_access_expire_in as string
  );

  const refreshToken = createToken(
    jwtPayload,
    config.jwt_refresh_secret as string,
    config.jwt_refresh_expire_in as string
  );

  return {
    accessToken,
    refreshToken,
    needsPasswordChange: user?.needsPasswordChange,
  };
};

const changePasswordIntoDB = async (
  userId: any,
  payload: { oldPassword: string; newPassword: string }
) => {
  const user = await User.isUserExistById(userId);

  if (!user) {
    throw new AppError(httpStatus.NOT_FOUND, "This user is not found !");
  }

  const isDeleted = user?.isDeleted;

  if (isDeleted) {
    throw new AppError(httpStatus.UNAUTHORIZED, "This user is deleted !");
  }

  const userStatus = user?.status;

  if (userStatus === "blocked") {
    throw new AppError(httpStatus.UNAUTHORIZED, "This user is blocked ! !");
  }

  if (!(await isPasswordMatched(payload.oldPassword, user.password))) {
    throw new AppError(httpStatus.UNAUTHORIZED, "Don't match password!!");
  }
  //hash new password
  const newHashedPassword = await bcrypt.hash(
    payload.newPassword,
    Number(config.bcrypt_salt)
  );
  await User.findByIdAndUpdate(userId, {
    password: newHashedPassword,
    needsPasswordChange: false,
    passwordChangedAt: new Date(),
  });

  return null;
};

/**
 * Forgot password: issue a one-time reset token (stored hashed, 30 min).
 * A password can only be reset by presenting the token via
 * POST /auth/reset-password — never by email alone.
 *
 * Email delivery needs SMTP env vars (SMTP_HOST, SMTP_USER, SMTP_PASS,
 * SMTP_FROM) AND a mail transport, neither of which is configured yet.
 * Until then we log that clearly and report `emailConfigured: false` so
 * the API/frontend can be honest instead of faking "email sent". The
 * response never reveals whether an account exists.
 */
const isResetEmailConfigured = () =>
  Boolean(
    process.env.SMTP_HOST &&
      process.env.SMTP_USER &&
      process.env.SMTP_PASS &&
      process.env.SMTP_FROM
  );

const requestPasswordReset = async (email: string) => {
  const emailConfigured = isResetEmailConfigured();
  const user: any = await User.findOne({
    email: String(email || "").toLowerCase().trim(),
    isDeleted: false,
  });
  if (user) {
    const token = crypto.randomBytes(32).toString("hex");
    const passwordResetToken = crypto
      .createHash("sha256")
      .update(token)
      .digest("hex");
    await User.findByIdAndUpdate(user._id, {
      passwordResetToken,
      passwordResetExpires: new Date(Date.now() + 30 * 60 * 1000),
    });
    if (emailConfigured) {
      // SMTP env is present but no mail transport is wired up yet, so
      // nothing was actually sent — say so in the logs, never fake it.
      console.error(
        "[password-reset] SMTP env vars are set but no mail transport is installed; reset email was NOT sent. Wire a transporter to deliver the /reset-password?token= link."
      );
    } else {
      console.warn(
        "[password-reset] SMTP is not configured (set SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_FROM); reset email was NOT sent."
      );
    }
  }
  return { emailConfigured: false };
};

const resetPasswordWithToken = async (payload: {
  token: string;
  newPassword: string;
}) => {
  if (!payload?.token || !payload?.newPassword || payload.newPassword.length < 6) {
    throw new AppError(httpStatus.BAD_REQUEST, "Invalid reset request");
  }
  const hashed = crypto.createHash("sha256").update(payload.token).digest("hex");
  const user: any = await User.findOne({
    passwordResetToken: hashed,
    passwordResetExpires: { $gt: new Date() },
    isDeleted: false,
  }).select("+passwordResetToken +passwordResetExpires");
  if (!user) {
    throw new AppError(httpStatus.BAD_REQUEST, "Reset link is invalid or expired");
  }
  const newHashedPassword = await bcrypt.hash(
    payload.newPassword,
    Number(config.bcrypt_salt)
  );
  await User.findByIdAndUpdate(user._id, {
    password: newHashedPassword,
    needsPasswordChange: false,
    passwordChangedAt: new Date(),
    passwordResetToken: null,
    passwordResetExpires: null,
  });
  return null;
};

const refreshTokenToAccessToken = async (token: string) => {
  const decoded = jwt.verify(
    token,
    config.jwt_refresh_secret as string
  ) as JwtPayload;

  const { email, iat } = decoded;

  const user: any = await User.isUserExistByEmail(email);

  if (!user) {
    throw new AppError(httpStatus.UNAUTHORIZED, "User not found!");
  }
  if (
    user.passwordChangedAt &&
    iat &&
    iat * 1000 < new Date(user.passwordChangedAt).getTime()
  ) {
    throw new AppError(httpStatus.UNAUTHORIZED, "Session expired, login again");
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

  const accessToken = createToken(
    jwtPayload,
    config.jwt_access_secret as string,
    config.jwt_access_expire_in as string
  );

  return {
    accessToken,
  };
};

const getAllUsersFromDB = async () => {
  const safe = "username email profilePicture isPremium role status createdAt";
  const user = await User.find({ role: "user", isDeleted: false }).select(safe);
  const premiumUser = await User.find({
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
};

const getSingleUserFromDB = async (id: string) => {
  const user = await User.findById(id).select(
    "username email profilePicture isPremium role status paymentStatus"
  );

  return user;
};

const getAllAdminFromDB = async () => {
  const res = await User.find({ role: "admin", isDeleted: false }).select("username email profilePicture isPremium role status");
  return res;
};

export const authServices = {
  getAllUsersFromDB,
  getAllAdminFromDB,
  getSingleUserFromDB,
  loginUser,
  changePasswordIntoDB,
  requestPasswordReset,
  resetPasswordWithToken,
  refreshTokenToAccessToken,
};
