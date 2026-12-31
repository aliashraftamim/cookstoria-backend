import { model, Schema } from "mongoose";
import { IsocialConnectivity } from "./socialConnection.interface";

const followersSchema = new Schema<IsocialConnectivity>({
  // Unique: one Follow doc per followed user. NOTE: if duplicate
  // userId docs already exist in the DB this index build will fail
  // until they are merged/deduped.
  userId: { type: String, required: true, unique: true, index: true },
  followers: [{ type: Schema.Types.ObjectId, ref: "User" }],
});

export const Follow = model<IsocialConnectivity>("Follow", followersSchema);
