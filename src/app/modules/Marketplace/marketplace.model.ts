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
    ratingCount: { type: Number, default: 0, min: 0 },
    // null = unlimited / stock not tracked for this item
    stock: { type: Number, default: null, min: 0 },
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
    discount: { type: Number, default: 0, min: 0 },
    couponCode: { type: String, trim: true, uppercase: true },
    deliveryFee: { type: Number, required: true, min: 0 },
    tip: { type: Number, default: 0, min: 0 },
    total: { type: Number, required: true, min: 0 },
    deliveryAddress: { type: String, required: true, trim: true },
    deliveryInstructions: { type: String, trim: true },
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
    deliveryCode: { type: String },
    paymentMethod: {
      type: String,
      enum: ["cash_on_delivery", "card"],
      default: "cash_on_delivery",
    },
    paymentStatus: {
      type: String,
      enum: ["unpaid", "paid", "refunded"],
      default: "unpaid",
    },
    paymentIntentId: { type: String },
    tipPaymentIntentIds: [{ type: String }],
    // Intents already refunded (idempotency for webhook/confirm retries)
    refundedPaymentIntentIds: [{ type: String }],
    refundPending: { type: Boolean, default: false },
    review: {
      rating: { type: Number, min: 1, max: 5 },
      comment: { type: String, trim: true },
      at: { type: Date },
    },
    etaMins: { type: Number, default: 35 },
    placedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

const couponSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, trim: true, uppercase: true, index: true },
    type: { type: String, enum: ["percent", "flat"], required: true },
    value: { type: Number, required: true, min: 0 },
    maxDiscount: { type: Number, min: 0 },
    minSubtotal: { type: Number, default: 0, min: 0 },
    usageCount: { type: Number, default: 0, min: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const FoodItem = model("FoodItem", foodItemSchema);
export const Order = model("Order", orderSchema);
export const Coupon = model("Coupon", couponSchema);
