import httpStatus from "http-status";
import AppError from "../../../error/appError";
import { Society } from "../Society/society.model";
import { SocietyMember } from "../SocietyMember/societyMember.model";
import { ChatMessage } from "./chat.model";

/**
 * Opening a public society's chat joins you to its group. Private
 * societies are members/admin only — opening the chat never grants
 * membership there. Nobody can add anyone else.
 */
const joinGroup = async (societyId: string, userId: string) => {
  const society: any = await Society.findById(societyId);
  if (!society || society.isBlocked || society.isDeleted)
    throw new AppError(httpStatus.NOT_FOUND, "Society not found");
  let member = await SocietyMember.findOne({ societyId, userId });
  if (member) return member;
  const isAdmin = String(society.admin) === String(userId);
  if (society.privacyType === "Private" && !isAdmin) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      "This society is private — chat is for members only"
    );
  }
  member = await SocietyMember.create({
    societyId,
    userId,
    role: isAdmin ? "Admin" : "Member",
  });
  return member;
};

const requireMember = async (societyId: string, userId: string) => {
  const member = await SocietyMember.findOne({ societyId, userId });
  if (member) return member;
  // Society admin without a member record still counts as a member.
  const society: any = await Society.findById(societyId).select("admin");
  if (society && String(society.admin) === String(userId)) {
    return SocietyMember.findOneAndUpdate(
      { societyId, userId },
      { $set: { role: "Admin" } },
      { upsert: true, new: true }
    );
  }
  throw new AppError(httpStatus.FORBIDDEN, "Join the society first");
};

const getMessages = async (societyId: string, userId: string, after?: string) => {
  await requireMember(societyId, userId);
  const query: any = { societyId };
  if (after) query.createdAt = { $gt: new Date(after) };
  return ChatMessage.find(query)
    .sort({ createdAt: 1 })
    .limit(100)
    .populate("userId", "username profilePicture isPremium")
    .lean();
};

const sendMessage = async (societyId: string, userId: string, text: string) => {
  await requireMember(societyId, userId);
  if (!text?.trim()) throw new AppError(httpStatus.BAD_REQUEST, "Message is empty");
  const msg = await ChatMessage.create({ societyId, userId, text: text.trim() });
  return ChatMessage.findById(msg._id)
    .populate("userId", "username profilePicture isPremium")
    .lean();
};

export const chatService = { joinGroup, getMessages, sendMessage };
