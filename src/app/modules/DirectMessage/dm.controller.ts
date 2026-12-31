import catchAsync from "../../utils/catchAsync";
import { dmService } from "./dm.service";

const uid = (req: any) => req.user?._id ?? req.user?.id;

const conversations = catchAsync(async (req: any, res) => {
  const result = await dmService.getConversations(uid(req));
  res.status(200).json({ success: true, message: "Conversations", data: result });
});

const list = catchAsync(async (req: any, res) => {
  const result = await dmService.getMessages(uid(req), req.params.userId, req.query.after);
  res.status(200).json({ success: true, message: "Messages", data: result });
});

const send = catchAsync(async (req: any, res) => {
  const result = await dmService.sendMessage(uid(req), req.params.userId, req.body?.text);
  res.status(200).json({ success: true, message: "Sent", data: result });
});

export const dmController = { conversations, list, send };
