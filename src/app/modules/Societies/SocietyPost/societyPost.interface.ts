import { ObjectId } from "mongoose";

export interface ISocietyPost {
  societyId: ObjectId;
  userId: ObjectId;
  content?: string;
  imageUrl?: string;
  pollOptions?: string[];
  pollVotes?: { userId: ObjectId; optionIndex: number }[];
  createdAt: Date;
}
