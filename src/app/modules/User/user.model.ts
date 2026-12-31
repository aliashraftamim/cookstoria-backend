import bcrypt from "bcryptjs";
import { Schema, model } from "mongoose";
import config from "../../config";
import { TUser, UserModel } from "./user.interface";

const userSchema = new Schema<TUser, UserModel>({
  username: {
    type: String,
    required: true,
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  profilePicture: {
    type: String,
    required: true,
  },
  bio: {
    type: String,
    default: "",
    trim: true,
    maxlength: 300,
  },
  password: {
    type: String,
    required: true,
    select: false,
  },
  role: {
    type: String,
    default: "user",
    enum: ["admin", "user"],
  },
  needsPasswordChange: {
    type: Boolean,
    default: true,
  },
  isDeleted: {
    type: Boolean,
    default: false,
  },
  status: {
    type: String,
    enum: ["active", "blocked"],
    default: "active",
  },
  isPremium: {
    type: Boolean,
    default: false,
  },
  passwordChangedAt: { type: Date },
  passwordResetToken: { type: String, select: false },
  passwordResetExpires: { type: Date, select: false },
  paymentStatus: {
    success: { type: Boolean },
    transaction: { type: String },
    amount: { type: Number },
    date: { type: String },
  },
});

userSchema.pre("save", async function (next) {
  this.password = await bcrypt.hash(this.password, Number(config.bcrypt_salt));
  this.needsPasswordChange = true;
  this.isDeleted = false;
  this.status = "active";
  next();
});

userSchema.statics.isUserExistByEmail = async function (email: string) {
  return await User.findOne({
    email,
    isDeleted: false,
    status: "active",
  }).select("+password");
};

userSchema.statics.isUserExistById = async function (_id: string) {
  return await User.findOne({
    _id,
    isDeleted: false,
    status: "active",
  }).select("+password");
};

userSchema.post("save", function (doc, next) {
  doc.password = "";
  next();
});

export const User = model<TUser, UserModel>("User", userSchema);
