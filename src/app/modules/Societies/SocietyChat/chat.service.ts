import httpStatus from "http-status";
import AppError from "../../../error/appError";
import { Society } from "../Society/society.model";
import { SocietyMember } from "../SocietyMember/societyMember.model";
import { ChatMessage } from "./chat.model";

/** Opening a society joins you to its group. Nobody can add anyone else. */
const joinGroup = async (societyId: string, userId: string) => {
  const society = await Society.findById(societyId);
  if (!society) throw new AppError(httpStatus.NOT_FOUND, "Society not found");
  let member = await SocietyMember.findOne({ societyId, userId });
  if (!member) member = await SocietyMember.create({ societyId, userId });
  return member;
};

const requireMember = async (societyId: string, userId: string) => {
  const member = await SocietyMember.findOne({ societyId, userId });
  if (!member) throw new AppError(httpStatus.FORBIDDEN, "Join the society first");
  return member;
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
