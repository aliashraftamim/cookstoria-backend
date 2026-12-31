import httpStatus from "http-status";
import AppError from "../../error/appError";
import { User } from "../User/user.model";
import { DirectMessage } from "./dm.model";

const pair = (a: string, b: string) => [a, b].sort();

/** People you can message + last message preview. */
const getConversations = async (userId: string) => {
  const users = await User.find({
    _id: { $ne: userId }, isDeleted: false, status: "active",
    username: { $not: /^(test|esc)\d/i },
    email: { $not: /@example\.com$/i },
  })
    .select("username profilePicture isPremium")
    .limit(50)
    .lean();
  const result = [];
  for (const u of users) {
    const last: any = await DirectMessage.findOne({
      participants: { $all: pair(userId, String(u._id)) },
    }).sort({ createdAt: -1 }).lean();
    const unread = await DirectMessage.countDocuments({
      participants: { $all: pair(userId, String(u._id)) },
      sender: u._id,
      readBy: { $ne: userId },
    });
    result.push({ user: u, lastMessage: last ?? null, unread });
  }
  return result.sort(
    (a, b) =>
      new Date(b.lastMessage?.createdAt ?? 0).getTime() -
      new Date(a.lastMessage?.createdAt ?? 0).getTime()
  );
};

const getMessages = async (userId: string, otherId: string, after?: string) => {
  const query: any = { participants: { $all: pair(userId, otherId) } };
  if (after) query.createdAt = { $gt: new Date(after) };
  const msgs = await DirectMessage.find(query).sort({ createdAt: 1 }).limit(100).lean();
  await DirectMessage.updateMany(
    { participants: { $all: pair(userId, otherId) }, sender: otherId, readBy: { $ne: userId } },
    { $addToSet: { readBy: userId } }
  );
  return msgs;
};

const sendMessage = async (userId: string, otherId: string, text: string) => {
  if (!text?.trim()) throw new AppError(httpStatus.BAD_REQUEST, "Message is empty");
  const other = await User.findById(otherId);
  if (!other) throw new AppError(httpStatus.NOT_FOUND, "User not found");
  return DirectMessage.create({
    participants: pair(userId, otherId),
    sender: userId,
    text: text.trim(),
    readBy: [userId],
  });
};

export const dmService = { getConversations, getMessages, sendMessage };
