import { Types } from "mongoose";

export type TOrderStatus =
  | "placed"
  | "confirmed"
  | "preparing"
  | "ready_for_pickup"
  | "picked_up"
  | "on_the_way"
  | "delivered"
  | "cancelled"
  | "rejected";

export const ORDER_STATUSES: TOrderStatus[] = [
  "placed",
  "confirmed",
  "preparing",
  "ready_for_pickup",
  "picked_up",
  "on_the_way",
  "delivered",
  "cancelled",
  "rejected",
];

export type TPaymentMethod = "cash_on_delivery" | "card";
export type TPaymentStatus = "unpaid" | "paid" | "refunded";

export interface TFoodItem {
  name: string;
  description: string;
  price: number; // BDT (৳)
  category: string;
  kitchenName: string;
  seller?: Types.ObjectId;
  image: string; // emoji or image URL
  rating: number;
  ratingCount: number;
  /** null = unlimited / not tracked */
  stock: number | null;
  prepTimeMins: number;
  isAvailable: boolean;
  tags: string[];
}

export interface TOrderItem {
  food: Types.ObjectId;
  name: string; // snapshot at order time
  price: number; // snapshot at order time
  qty: number;
}

export interface TRider {
  name: string;
  phone: string;
  rating?: number;
}

export interface TOrder {
  user: Types.ObjectId;
  items: TOrderItem[];
  subtotal: number;
  discount: number;
  couponCode?: string;
  deliveryFee: number;
  tip: number;
  total: number;
  deliveryAddress: string;
  deliveryInstructions?: string;
  phone: string;
  status: TOrderStatus;
  statusHistory: { status: TOrderStatus; at: Date }[];
  rider?: TRider;
  /** 4-digit code the customer gives the rider to confirm delivery */
  deliveryCode: string;
  paymentMethod: TPaymentMethod;
  paymentStatus: TPaymentStatus;
  /** Stripe PaymentIntent id for card orders */
  paymentIntentId?: string;
  /** Stripe PaymentIntent ids already applied as tips (idempotency) */
  tipPaymentIntentIds: string[];
  /** true when a refund was due but the Stripe refund call failed */
  refundPending: boolean;
  review?: { rating: number; comment?: string; at: Date };
  etaMins: number;
  placedAt: Date;
}

export interface TCoupon {
  code: string;
  type: "percent" | "flat";
  value: number; // percent (10 = 10%) or flat BDT amount
  maxDiscount?: number; // cap for percent coupons, BDT
  minSubtotal: number; // BDT
  usageCount: number;
  isActive: boolean;
}
