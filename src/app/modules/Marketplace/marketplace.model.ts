import { Schema, model } from "mongoose";
import { ORDER_STATUSES } from "./marketplace.interface";

const foodItemSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "", trim: true },
    price: { type: Number, required: true, min: 0 },
    category: { type: String, required: true, trim: true, index: true },
    kitchenName: { type: String, required: true, trim: true },
    seller: { type: Schema.Types.ObjectId, ref: "User" },
    image: { type: String, default: "🍽️" },
    rating: { type: Number, default: 4.5, min: 0, max: 5 },
    prepTimeMins: { type: Number, default: 20, min: 1 },
    isAvailable: { type: Boolean, default: true },
    tags: [{ type: String }],
  },
  { timestamps: true }
);

const orderSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    items: [
      {
        food: { type: Schema.Types.ObjectId, ref: "FoodItem", required: true },
        name: { type: String, required: true },
        price: { type: Number, required: true, min: 0 },
        qty: { type: Number, required: true, min: 1 },
      },
    ],
    subtotal: { type: Number, required: true, min: 0 },
    deliveryFee: { type: Number, required: true, min: 0 },
    tip: { type: Number, default: 0, min: 0 },
    total: { type: Number, required: true, min: 0 },
    deliveryAddress: { type: String, required: true, trim: true },
    phone: { type: String, default: "", trim: true },
    status: { type: String, enum: ORDER_STATUSES, default: "placed", index: true },
    statusHistory: [
      {
        status: { type: String, enum: ORDER_STATUSES, required: true },
        at: { type: Date, default: Date.now },
      },
    ],
    rider: {
      name: { type: String },
      phone: { type: String },
      rating: { type: Number },
    },
    etaMins: { type: Number, default: 35 },
    placedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export const FoodItem = model("FoodItem", foodItemSchema);
export const Order = model("Order", orderSchema);
