import httpStatus from "http-status";
import Stripe from "stripe";
import config from "../../config";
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

/** Premium membership price: $200, charged in USD cents via Stripe. */
const PREMIUM_AMOUNT_CENTS = 20000;

/**
 * Verify a client-supplied PaymentIntent id with Stripe server-side.
 * The client's `isPremium` assertion is never trusted on its own:
 * - No STRIPE_SECRET_KEY configured -> premium is NOT granted (503).
 * - Intent missing / not succeeded / wrong amount or currency -> 400.
 * - Intent already redeemed by another account -> 400.
 * Returns the verified paymentStatus to store.
 */
const verifyPremiumPayment = async (userId: string, transactionId: unknown) => {
  if (!transactionId || typeof transactionId !== "string") {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "A payment transaction is required to activate Premium"
    );
  }
  if (!config.stripe_secret_key) {
    throw new AppError(
      httpStatus.SERVICE_UNAVAILABLE,
      "Premium payments are not configured on the server yet, so Premium was not activated"
    );
  }

  const alreadyUsed = await User.findOne({
    "paymentStatus.transaction": transactionId,
    _id: { $ne: userId },
  }).select("_id");
  if (alreadyUsed) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "This payment has already been used for another account"
    );
  }

  const stripe = new Stripe(config.stripe_secret_key);
  let intent: Stripe.PaymentIntent;
  try {
    intent = await stripe.paymentIntents.retrieve(transactionId);
  } catch {
    throw new AppError(httpStatus.BAD_REQUEST, "Payment could not be verified");
  }

  if (
    intent.status !== "succeeded" ||
    intent.currency !== "usd" ||
    intent.amount < PREMIUM_AMOUNT_CENTS
  ) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "Payment could not be verified as a completed Premium payment"
    );
  }

  return {
    success: true,
    transaction: intent.id,
    amount: intent.amount / 100,
    date: new Date(intent.created * 1000).toISOString(),
  };
};

/**
 * Authenticated update with ownership + field allowlists:
 * - Admin: may block/unblock/delete/restore and manage premium.
 * - Own account: profile fields, plus premium upgrade only after the
 *   Stripe PaymentIntent is verified server-side (see above).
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
  } else if (payload.isPremium === true) {
    // Reject bare client assertions: grant only on verified payment.
    allowed.paymentStatus = await verifyPremiumPayment(
      userId,
      payload.paymentStatus?.transaction
    );
    allowed.isPremium = true;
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

/**
 * Admin-only (route guarded by auth("admin")): promote the existing
 * account with this email to admin, or create a brand-new admin account
 * when username/password/profilePicture are supplied. Public registration
 * can never grant the admin role.
 */
const createOrPromoteAdminIntoDB = async (payload: any) => {
  const email = String(payload?.email || "").toLowerCase().trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AppError(httpStatus.BAD_REQUEST, "A valid email is required");
  }

  const existing = await User.findOne({ email });
  if (existing) {
    if (existing.isDeleted || existing.status === "blocked") {
      throw new AppError(
        httpStatus.BAD_REQUEST,
        "That account is deleted or blocked and cannot be promoted"
      );
    }
    const promoted = await User.findByIdAndUpdate(
      existing._id,
      { $set: { role: "admin" } },
      { new: true, runValidators: true }
    ).select("-password");
    return { user: promoted, promoted: true };
  }

  const { username, password, profilePicture } = payload ?? {};
  if (!username?.trim() || !password || !profilePicture?.trim()) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "No account with that email — provide username, password and profile picture to create a new admin"
    );
  }
  if (String(password).length < 6) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "Password must be at least 6 characters"
    );
  }

  const created = await User.create({
    username: username.trim(),
    email,
    password,
    profilePicture: profilePicture.trim(),
    role: "admin",
    isPremium: false,
    paymentStatus: { success: false, amount: 0 },
  });
  return { user: created, promoted: false };
};

export const userServices = {
  createNewUserIntoDB,
  createOrPromoteAdminIntoDB,
  updateUserIntoDb,
  updateUserProfileIntoDb,
};
