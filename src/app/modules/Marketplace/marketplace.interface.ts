import { Types } from "mongoose";

export type TOrderStatus =
  | "placed"
  | "confirmed"
  | "preparing"
  | "picked_up"
  | "on_the_way"
  | "delivered"
  | "cancelled";

export const ORDER_STATUSES: TOrderStatus[] = [
  "placed",
  "confirmed",
  "preparing",
  "picked_up",
  "on_the_way",
  "delivered",
  "cancelled",
];

export interface TFoodItem {
  name: string;
  description: string;
  price: number; // BDT (৳)
  category: string;
  kitchenName: string;
  seller?: Types.ObjectId;
  image: string; // emoji or image URL
  rating: number;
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

export interface TOrder {
  user: Types.ObjectId;
  items: TOrderItem[];
  subtotal: number;
  deliveryFee: number;
  tip: number;
  total: number;
  deliveryAddress: string;
  phone: string;
  status: TOrderStatus;
  statusHistory: { status: TOrderStatus; at: Date }[];
  rider?: { name: string; phone: string; rating: number };
  etaMins: number;
  placedAt: Date;
}
