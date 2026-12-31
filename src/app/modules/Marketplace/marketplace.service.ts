import httpStatus from "http-status";
import AppError from "../../error/appError";
import { TOrderStatus } from "./marketplace.interface";
import { FoodItem, Order } from "./marketplace.model";
import { seedFoodsIfEmpty } from "./marketplace.seed";

export const DELIVERY_FEE = 60; // BDT, flat for now
const FREE_DELIVERY_ABOVE = 1000;

const getFoods = async (query: { search?: string; category?: string }) => {
  await seedFoodsIfEmpty();
  const filter: any = { isAvailable: true };
  if (query.category && query.category !== "All") filter.category = query.category;
  if (query.search) {
    filter.$or = [
      { name: { $regex: query.search, $options: "i" } },
      { description: { $regex: query.search, $options: "i" } },
      { kitchenName: { $regex: query.search, $options: "i" } },
    ];
  }
  return FoodItem.find(filter).sort({ rating: -1, createdAt: -1 }).lean();
};

const getFoodById = async (id: string) => {
  const food = await FoodItem.findById(id).lean();
  if (!food) throw new AppError(httpStatus.NOT_FOUND, "Food item not found");
  return food;
};

const createFood = async (userId: string, payload: any) => {
  return FoodItem.create({ ...payload, seller: userId });
};

const placeOrder = async (
  userId: string,
  payload: {
    items: { foodId: string; qty: number }[];
    deliveryAddress: string;
    phone?: string;
    tip?: number;
  }
) => {
  // Server computes every total from DB prices — client totals are never trusted.
  const foods = await FoodItem.find({
    _id: { $in: payload.items.map((i) => i.foodId) },
    isAvailable: true,
  }).lean();
  if (foods.length !== payload.items.length) {
    throw new AppError(httpStatus.BAD_REQUEST, "One or more items are unavailable");
  }
  const byId = new Map(foods.map((f: any) => [String(f._id), f]));
  const items = payload.items.map((i) => {
    const food: any = byId.get(i.foodId);
    return { food: food._id, name: food.name, price: food.price, qty: i.qty };
  });
  const subtotal = items.reduce((sum, i) => sum + i.price * i.qty, 0);
  const deliveryFee = subtotal >= FREE_DELIVERY_ABOVE ? 0 : DELIVERY_FEE;
  const tip = Math.max(0, Math.round(payload.tip ?? 0));
  const total = subtotal + deliveryFee + tip;
  const etaMins = Math.max(...foods.map((f: any) => f.prepTimeMins ?? 20)) + 20;

  return Order.create({
    user: userId,
    items,
    subtotal,
    deliveryFee,
    tip,
    total,
    deliveryAddress: payload.deliveryAddress,
    phone: payload.phone ?? "",
    status: "placed",
    statusHistory: [{ status: "placed", at: new Date() }],
    etaMins,
    placedAt: new Date(),
  });
};

const getMyOrders = async (userId: string) => {
  return Order.find({ user: userId }).sort({ placedAt: -1 }).lean();
};

const getOrderById = async (userId: string, role: string, id: string) => {
  const order: any = await Order.findById(id).lean();
  if (!order) throw new AppError(httpStatus.NOT_FOUND, "Order not found");
  if (role !== "admin" && String(order.user) !== String(userId)) {
    throw new AppError(httpStatus.FORBIDDEN, "This is not your order");
  }
  return order;
};

const updateOrderStatus = async (
  userId: string,
  role: string,
  id: string,
  status: TOrderStatus,
  rider?: { name: string; phone?: string; rating?: number }
) => {
  const order: any = await Order.findById(id);
  if (!order) throw new AppError(httpStatus.NOT_FOUND, "Order not found");
  // Owner-or-admin for now (demo "simulate" button); tighten to
  // admin/seller/rider when those roles/apps exist.
  if (role !== "admin" && String(order.user) !== String(userId)) {
    throw new AppError(httpStatus.FORBIDDEN, "This is not your order");
  }
  if (order.status === "delivered" || order.status === "cancelled") {
    throw new AppError(httpStatus.BAD_REQUEST, `Order is already ${order.status}`);
  }
  order.status = status;
  order.statusHistory.push({ status, at: new Date() });
  if (rider?.name) order.rider = rider;
  await order.save();
  return order;
};

const addTip = async (userId: string, id: string, amount: number) => {
  const order: any = await Order.findById(id);
  if (!order) throw new AppError(httpStatus.NOT_FOUND, "Order not found");
  if (String(order.user) !== String(userId)) {
    throw new AppError(httpStatus.FORBIDDEN, "This is not your order");
  }
  if (order.status === "cancelled") {
    throw new AppError(httpStatus.BAD_REQUEST, "Cannot tip a cancelled order");
  }
  const extra = Math.round(amount);
  order.tip += extra;
  order.total += extra;
  await order.save();
  return order;
};

const cancelOrder = async (userId: string, id: string) => {
  const order: any = await Order.findById(id);
  if (!order) throw new AppError(httpStatus.NOT_FOUND, "Order not found");
  if (String(order.user) !== String(userId)) {
    throw new AppError(httpStatus.FORBIDDEN, "This is not your order");
  }
  if (["picked_up", "on_the_way", "delivered", "cancelled"].includes(order.status)) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "Order can no longer be cancelled (already picked up)"
    );
  }
  order.status = "cancelled";
  order.statusHistory.push({ status: "cancelled", at: new Date() });
  await order.save();
  return order;
};

export const marketplaceService = {
  getFoods,
  getFoodById,
  createFood,
  placeOrder,
  getMyOrders,
  getOrderById,
  updateOrderStatus,
  addTip,
  cancelOrder,
};
