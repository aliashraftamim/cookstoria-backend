import catchAsync from "../../../utils/catchAsync";
import { chatService } from "./chat.service";

const uid = (req: any) => req.user?._id ?? req.user?.id;

const join = catchAsync(async (req: any, res) => {
  const result = await chatService.joinGroup(req.params.societyId, uid(req));
  res.status(200).json({ success: true, message: "Joined group", data: result });
});

const list = catchAsync(async (req: any, res) => {
  const result = await chatService.getMessages(req.params.societyId, uid(req), req.query.after);
  res.status(200).json({ success: true, message: "Messages", data: result });
});

const send = catchAsync(async (req: any, res) => {
  const result = await chatService.sendMessage(req.params.societyId, uid(req), req.body?.text);
  res.status(200).json({ success: true, message: "Sent", data: result });
});

export const chatController = { join, list, send };
