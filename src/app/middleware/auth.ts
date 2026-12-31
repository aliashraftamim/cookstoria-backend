import { NextFunction, Request, Response } from "express";
import httpStatus from "http-status";
import jwt, { JwtPayload } from "jsonwebtoken";

import config from "../config";
import AppError from "../error/appError";
import { TUserRole } from "../modules/User/user.interface";
import { User } from "../modules/User/user.model";
import catchAsync from "../utils/catchAsync";

const auth = (...requiredRoles: TUserRole[]) => {
  return catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    if (!token) {
      throw new AppError(httpStatus.UNAUTHORIZED, "You are not authorized!");
    }

    let decoded;
    try {
      decoded = jwt.verify(
        token,
        config.jwt_access_secret as string
      ) as JwtPayload;
    } catch (err) {
      throw new AppError(
        httpStatus.UNAUTHORIZED,
        "Unauthorized for this user!!!"
      );
    }

    const { email, role } = decoded;

    const user = await User.isUserExistByEmail(email);

    if (!user) {
      throw new AppError(httpStatus.NOT_FOUND, "This user is not found !");
    }

    const isDeleted = user?.isDeleted;

    if (isDeleted) {
      throw new AppError(httpStatus.UNAUTHORIZED, "This user is deleted !");
    }

    if (
      (user as any).passwordChangedAt &&
      decoded.iat &&
      decoded.iat * 1000 <
        new Date((user as any).passwordChangedAt).getTime()
    ) {
      throw new AppError(
        httpStatus.UNAUTHORIZED,
        "Session expired, login again"
      );
    }

    const userStatus = user?.status;

    if (userStatus === "blocked") {
      throw new AppError(httpStatus.UNAUTHORIZED, "This user is blocked ! !");
    }

    if (requiredRoles.length > 0 && !requiredRoles.includes(role)) {
      throw new AppError(
        httpStatus.UNAUTHORIZED,
        "You are not authorized  hi!"
      );
    }

    (req as any).user = { ...decoded, _id: user._id, id: String(user._id), role: user.role };
    next();
  });
};

/**
 * Like auth(), but never rejects: if a valid token is present, req.user
 * is populated the same way; otherwise the request continues as a guest.
 * For public endpoints that personalize when logged in (e.g. isFollowing).
 */
export const optionalAuth = catchAsync(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const token = (req.headers.authorization || "").replace(
        /^Bearer\s+/i,
        ""
      );
      if (token) {
        const decoded = jwt.verify(
          token,
          config.jwt_access_secret as string
        ) as JwtPayload;
        const user = await User.isUserExistByEmail(decoded.email);
        if (user && !user.isDeleted && user.status !== "blocked") {
          (req as any).user = {
            ...decoded,
            _id: user._id,
            id: String(user._id),
            role: user.role,
          };
        }
      }
    } catch {
      // Invalid/expired token on a public route = guest, not an error.
    }
    next();
  }
);

export default auth;
