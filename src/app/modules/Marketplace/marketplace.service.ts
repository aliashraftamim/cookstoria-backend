import { randomInt } from "crypto";
import httpStatus from "http-status";
import Stripe from "stripe";
import config from "../../config";
import AppError from "../../error/appError";
import { TOrderStatus, TPaymentMethod, TRider } from "./marketplace.interface";
import { Coupon, FoodItem, Order } from "./marketplace.model";
import { seedCoupons, seedFoodsIfEmpty } from "./marketplace.seed";

export const DELIVERY_FEE = 60; // BDT, flat for now
const FREE_DELIVERY_ABOVE = 1000;
const MIN_ORDER_SUBTOTAL = 100; // BDT

// Demo rider pool used by assign-rider when no rider details are supplied.
const DEMO_RIDERS: TRider[] = [
  { name: "Rahim Uddin", phone: "01711000001", rating: 4.9 },
  { name: "Karim Sheikh", phone: "01711000002", rating: 4.8 },
  { name: "Tanvir Hasan", phone: "01711000003", rating: 4.7 },
  { name: "Shakil Ahmed", phone: "01711000004", rating: 4.8 },
];

/** Allowed status transitions. delivered/cancelled/rejected are terminal. */
const TRANSITIONS: Record<TOrderStatus, TOrderStatus[]> = {
  placed: ["confirmed", "rejected", "cancelled"],
  confirmed: ["preparing", "cancelled"],
  preparing: ["ready_for_pickup", "cancelled"],
  ready_for_pickup: ["picked_up", "cancelled"],
  picked_up: ["on_the_way"],
  on_the_way: ["delivered"],
  delivered: [],
  cancelled: [],
  rejected: [],
};

// ---------------------------------------------------------------- helpers

const isAdmin = (role?: string) => role === "admin";

/** Fill in fields added in v2 for orders/foods created before they existed. */
const normalizeFood = (food: any) =>
  food
    ? { ...food, stock: food.stock ?? null, ratingCount: food.ratingCount ?? 0 }
    : food;

const normalizeOrder = (order: any) =>
  order
    ? {
        ...order,
        discount: order.discount ?? 0,
        paymentMethod: order.paymentMethod ?? "cash_on_delivery",
        paymentStatus:
          order.paymentStatus ??
          (order.status === "delivered" ? "paid" : "unpaid"),
        refundPending: order.refundPending ?? false,
      }
    : order;

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Customer secrets must not leak to a non-owner seller: the delivery
 * code is the customer's OTP and payment intent ids are theirs.
 * Owner and admin views keep them.
 */
const sanitizeOrder = (order: any, viewer: { isOwner: boolean; role?: string }) => {
  const normalized = normalizeOrder(order);
  if (!normalized || viewer.isOwner || isAdmin(viewer.role)) return normalized;
  const {
    deliveryCode,
    paymentIntentId,
    tipPaymentIntentIds,
    refundedPaymentIntentIds,
    ...rest
  } =
    normalized;
  return rest;
};

const findOrderOr404 = async (id: string) => {
  const order: any = await Order.findById(id);
  if (!order) throw new AppError(httpStatus.NOT_FOUND, "Order not found");
  return order;
};

/**
 * Who is acting on this order?
 * - owner: the customer who placed it
 * - seller: owns at least one food in the order
 * - hasSeller: at least one food in the order has a seller at all.
 *   Seeded catalogue foods have no seller, so for those orders the owner
 *   is allowed to act as the seller/rider too — otherwise the solo demo
 *   (one user ordering seeded food) could never advance an order.
 */
const orderActors = async (order: any, userId: string) => {
  const foods: any[] = await FoodItem.find({
    _id: { $in: order.items.map((i: any) => i.food) },
  })
    .select("seller")
    .lean();
  const sellerIds = foods
    .map((f) => (f.seller ? String(f.seller) : null))
    .filter(Boolean) as string[];
  return {
    isOwner: String(order.user) === String(userId),
    isSeller: sellerIds.includes(String(userId)),
    hasSeller: sellerIds.length > 0,
  };
};

/** Seller-or-admin check, with the seeded-food demo allowance for the owner. */
const canActAsSeller = (
  actors: { isOwner: boolean; isSeller: boolean; hasSeller: boolean },
  role?: string
) => isAdmin(role) || actors.isSeller || (!actors.hasSeller && actors.isOwner);

const restoreStock = async (order: any) => {
  await Promise.all(
    order.items.map((item: any) =>
      FoodItem.updateOne(
        { _id: item.food, stock: { $ne: null } },
        { $inc: { stock: item.qty } }
      )
    )
  );
};

// ------------------------------------------------------------------ stripe

let stripeClient: Stripe | null = null;

/**
 * Lazily build the Stripe client. Prices are in BDT (৳), so PaymentIntents
 * use currency "bdt" and amounts in poisha (total * 100) — the smallest
 * BDT unit Stripe expects. NOTE: confirm the Stripe account supports BDT
 * presentment; in test mode this works with test keys.
 */
const getStripe = (): Stripe => {
  if (!config.stripe_secret_key) {
    throw new AppError(
      httpStatus.SERVICE_UNAVAILABLE,
      "Stripe is not configured on server"
    );
  }
  if (!stripeClient) stripeClient = new Stripe(config.stripe_secret_key);
  return stripeClient;
};

/**
 * Refund a paid card order on cancel/reject. Never blocks the
 * cancel/reject: on failure the order is flagged refundPending for
 * manual follow-up and the error is logged.
 */
const attemptRefund = async (order: any) => {
  const tipIntentIds: string[] = [...(order.tipPaymentIntentIds ?? [])];
  const mainIntentId =
    order.paymentStatus === "paid" && order.paymentMethod === "card"
      ? order.paymentIntentId
      : undefined;
  if (order.paymentStatus === "paid" && !mainIntentId) {
    // Paid but nothing to refund through Stripe (should not normally happen).
    order.refundPending = true;
  }
  if (!mainIntentId && tipIntentIds.length === 0) return;

  let stripe: Stripe;
  try {
    stripe = getStripe();
  } catch {
    order.refundPending = true;
    return;
  }

  // Refund the order payment and every extra-tip intent. Each is
  // attempted independently; failures flag refundPending but never
  // block the cancel/reject. Succeeded tip intents are dropped from
  // the list so a retry cannot double-refund them.
  const refundedIds: string[] = [...(order.refundedPaymentIntentIds ?? [])];
  const remainingTipIds: string[] = [];
  for (const intentId of tipIntentIds) {
    if (refundedIds.includes(intentId)) continue;
    try {
      await stripe.refunds.create({ payment_intent: intentId });
      refundedIds.push(intentId);
    } catch (err) {
      console.error(
        `Stripe tip refund failed for order ${order._id} (PI ${intentId}):`,
        err
      );
      remainingTipIds.push(intentId);
      order.refundPending = true;
    }
  }
  order.tipPaymentIntentIds = remainingTipIds;
  order.refundedPaymentIntentIds = refundedIds;

  if (mainIntentId && !refundedIds.includes(mainIntentId)) {
    try {
      await stripe.refunds.create({ payment_intent: mainIntentId });
      refundedIds.push(mainIntentId);
      order.refundedPaymentIntentIds = refundedIds;
      order.paymentStatus = "refunded";
      if (remainingTipIds.length === 0) order.refundPending = false;
    } catch (err) {
      console.error(
        `Stripe refund failed for order ${order._id} (PI ${mainIntentId}):`,
        err
      );
      order.refundPending = true;
    }
  }
};

// ----------------------------------------------------------------- coupons

const computeDiscount = (coupon: any, subtotal: number): number => {
  if (coupon.type === "percent") {
    const raw = Math.round((subtotal * coupon.value) / 100);
    return Math.min(raw, coupon.maxDiscount ?? raw, subtotal);
  }
  return Math.min(coupon.value, subtotal);
};

/** Returns { valid, code, discount, message } — never throws for bad coupons. */
const evaluateCoupon = async (rawCode: string, subtotal: number) => {
  const code = String(rawCode ?? "").trim().toUpperCase();
  await seedCoupons();
  const coupon: any = await Coupon.findOne({ code, isActive: true }).lean();
  if (!coupon) {
    return { valid: false, code, discount: 0, message: "Invalid coupon code" };
  }
  if (subtotal < (coupon.minSubtotal ?? 0)) {
    return {
      valid: false,
      code,
      discount: 0,
      message: `This coupon needs a minimum subtotal of ৳${coupon.minSubtotal}`,
    };
  }
  const discount = computeDiscount(coupon, subtotal);
  return {
    valid: true,
    code,
    discount,
    message: `Coupon applied — ৳${discount} off`,
  };
};

const validateCoupon = async (payload: { code: string; subtotal: number }) =>
  evaluateCoupon(payload.code, payload.subtotal);

// ------------------------------------------------------------------- foods

const getFoods = async (query: {
  search?: string;
  category?: string;
  /** Seller menu: also include the viewer's own unavailable foods. */
  includeUnavailable?: boolean;
  viewerId?: string;
}) => {
  await seedFoodsIfEmpty();
  const and: any[] = [];
  if (query.includeUnavailable && query.viewerId) {
    and.push({
      $or: [{ isAvailable: true }, { seller: query.viewerId }],
    });
  } else {
    and.push({ isAvailable: true });
  }
  if (query.category && query.category !== "All")
    and.push({ category: query.category });
  if (query.search) {
    const pattern = escapeRegex(query.search);
    and.push({
      $or: [
        { name: { $regex: pattern, $options: "i" } },
        { description: { $regex: pattern, $options: "i" } },
        { kitchenName: { $regex: pattern, $options: "i" } },
      ],
    });
  }
  const filter: any = { $and: and };
  const foods = await FoodItem.find(filter).sort({ rating: -1, createdAt: -1 }).lean();
  return foods.map(normalizeFood);
};

const getFoodById = async (id: string) => {
  const food = await FoodItem.findById(id).lean();
  if (!food) throw new AppError(httpStatus.NOT_FOUND, "Food item not found");
  return normalizeFood(food);
};

const createFood = async (userId: string, payload: any) => {
  return FoodItem.create({ ...payload, seller: userId });
};

const updateFoodAvailability = async (
  userId: string,
  role: string,
  id: string,
  isAvailable: boolean
) => {
  const food: any = await FoodItem.findById(id);
  if (!food) throw new AppError(httpStatus.NOT_FOUND, "Food item not found");
  if (!isAdmin(role) && String(food.seller ?? "") !== String(userId)) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      "Only the food's owner or an admin can change its availability"
    );
  }
  food.isAvailable = isAvailable;
  await food.save();
  return normalizeFood(food.toObject());
};

// ------------------------------------------------------------------ orders

const placeOrder = async (
  userId: string,
  payload: {
    items: { foodId: string; qty: number }[];
    deliveryAddress: string;
    deliveryInstructions?: string;
    phone?: string;
    tip?: number;
    paymentMethod?: TPaymentMethod;
    couponCode?: string;
  }
) => {
  // Aggregate duplicate lines for the same food before checking stock.
  const qtyByFood = new Map<string, number>();
  for (const item of payload.items) {
    qtyByFood.set(item.foodId, (qtyByFood.get(item.foodId) ?? 0) + item.qty);
  }

  // Server computes every total from DB prices — client totals are never trusted.
  const foods: any[] = await FoodItem.find({
    _id: { $in: [...qtyByFood.keys()] },
  }).lean();
  const byId = new Map(foods.map((f: any) => [String(f._id), f]));

  const items = [...qtyByFood.entries()].map(([foodId, qty]) => {
    const food: any = byId.get(foodId);
    if (!food) {
      throw new AppError(httpStatus.BAD_REQUEST, "One or more items are unavailable");
    }
    if (food.isAvailable === false) {
      throw new AppError(httpStatus.BAD_REQUEST, `${food.name} is unavailable`);
    }
    if (food.stock != null && food.stock < qty) {
      throw new AppError(
        httpStatus.BAD_REQUEST,
        `Insufficient stock for ${food.name} (only ${food.stock} left)`
      );
    }
    return { food: food._id, name: food.name, price: food.price, qty };
  });

  const subtotal = items.reduce((sum, i) => sum + i.price * i.qty, 0);
  if (subtotal < MIN_ORDER_SUBTOTAL) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      `Minimum order subtotal is ৳${MIN_ORDER_SUBTOTAL}`
    );
  }

  let discount = 0;
  let couponCode: string | undefined;
  if (payload.couponCode?.trim()) {
    const result = await evaluateCoupon(payload.couponCode, subtotal);
    if (!result.valid) throw new AppError(httpStatus.BAD_REQUEST, result.message);
    discount = result.discount;
    couponCode = result.code;
  }

  const deliveryFee = subtotal >= FREE_DELIVERY_ABOVE ? 0 : DELIVERY_FEE;
  const tip = Math.max(0, Math.round(payload.tip ?? 0));
  const total = Math.max(0, subtotal - discount + deliveryFee + tip);
  const etaMins = Math.max(...foods.map((f: any) => f.prepTimeMins ?? 20)) + 20;
  const paymentMethod: TPaymentMethod = payload.paymentMethod ?? "cash_on_delivery";

  // Decrement tracked stock atomically (guarded so concurrent orders
  // cannot oversell); roll back earlier decrements if any item fails.
  const decremented: { food: any; qty: number }[] = [];
  try {
    for (const item of items) {
      const food: any = byId.get(String(item.food));
      if (food.stock == null) continue;
      const updated = await FoodItem.updateOne(
        { _id: item.food, stock: { $gte: item.qty } },
        { $inc: { stock: -item.qty } }
      );
      if (updated.modifiedCount !== 1) {
        throw new AppError(
          httpStatus.BAD_REQUEST,
          `Insufficient stock for ${item.name}`
        );
      }
      decremented.push(item);
    }

    const order = await Order.create({
      user: userId,
      items,
      subtotal,
      discount,
      couponCode,
      deliveryFee,
      tip,
      total,
      deliveryAddress: payload.deliveryAddress,
      deliveryInstructions: payload.deliveryInstructions,
      phone: payload.phone ?? "",
      status: "placed",
      statusHistory: [{ status: "placed", at: new Date() }],
      deliveryCode: String(randomInt(0, 10000)).padStart(4, "0"),
      paymentMethod,
      // Card orders start unpaid: payment happens via Stripe
      // (POST /orders/:id/payment-intent + confirm-payment).
      // Cash on delivery is collected (marked paid) on delivery.
      paymentStatus: "unpaid",
      etaMins,
      placedAt: new Date(),
    });

    if (couponCode) {
      await Coupon.updateOne({ code: couponCode }, { $inc: { usageCount: 1 } });
    }
    return order;
  } catch (err) {
    await Promise.all(
      decremented.map((item) =>
        FoodItem.updateOne({ _id: item.food }, { $inc: { stock: item.qty } })
      )
    );
    throw err;
  }
};

const getMyOrders = async (userId: string) => {
  const orders = await Order.find({ user: userId }).sort({ placedAt: -1 }).lean();
  return orders.map(normalizeOrder);
};

const getSellerOrders = async (userId: string, role: string) => {
  if (isAdmin(role)) {
    const orders = await Order.find({}).sort({ placedAt: -1 }).lean();
    return orders.map((o: any) =>
      sanitizeOrder(o, { isOwner: String(o.user) === String(userId), role })
    );
  }
  const myFoods = await FoodItem.find({ seller: userId }).select("_id").lean();
  const orders = await Order.find({
    "items.food": { $in: myFoods.map((f: any) => f._id) },
  })
    .sort({ placedAt: -1 })
    .lean();
  // Non-owner sellers must not see the customer's delivery code / PIs.
  return orders.map((o: any) =>
    sanitizeOrder(o, { isOwner: String(o.user) === String(userId), role })
  );
};

const getOrderById = async (userId: string, role: string, id: string) => {
  const order: any = await Order.findById(id).lean();
  if (!order) throw new AppError(httpStatus.NOT_FOUND, "Order not found");
  const actors = await orderActors(order, userId);
  if (!isAdmin(role) && !actors.isOwner && !actors.isSeller) {
    throw new AppError(httpStatus.FORBIDDEN, "This is not your order");
  }
  return sanitizeOrder(order, { isOwner: actors.isOwner, role });
};

const updateOrderStatus = async (
  userId: string,
  role: string,
  id: string,
  status: TOrderStatus,
  opts: { deliveryCode?: string; rider?: TRider } = {}
) => {
  const order = await findOrderOr404(id);
  const actors = await orderActors(order, userId);
  if (!isAdmin(role) && !actors.isOwner && !actors.isSeller) {
    throw new AppError(httpStatus.FORBIDDEN, "This is not your order");
  }

  const from = order.status as TOrderStatus;
  if (!TRANSITIONS[from]?.includes(status)) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      `Cannot move order from ${from} to ${status}`
    );
  }

  // Unpaid card orders must not be advanced (kitchen would cook for
  // free); cancelling/rejecting them is still allowed.
  if (
    order.paymentMethod === "card" &&
    order.paymentStatus !== "paid" &&
    status !== "cancelled" &&
    status !== "rejected"
  ) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "This card order is unpaid — it cannot be advanced until payment succeeds"
    );
  }

  // Role checks per target status.
  const sellerAction = canActAsSeller(actors, role);
  if (["confirmed", "rejected", "preparing", "ready_for_pickup"].includes(status)) {
    if (!sellerAction) {
      throw new AppError(
        httpStatus.FORBIDDEN,
        "Only the seller or an admin can do this"
      );
    }
  } else if (["picked_up", "on_the_way", "delivered"].includes(status)) {
    // Rider steps, simulated by seller/admin/owner until a rider app exists.
    if (!sellerAction && !actors.isOwner) {
      throw new AppError(
        httpStatus.FORBIDDEN,
        "Only the seller, rider or an admin can do this"
      );
    }
  } else if (status === "cancelled") {
    if (from === "ready_for_pickup") {
      if (!isAdmin(role)) {
        throw new AppError(
          httpStatus.FORBIDDEN,
          "Only an admin can cancel an order that is ready for pickup"
        );
      }
    } else if (from === "preparing") {
      if (!sellerAction) {
        throw new AppError(
          httpStatus.FORBIDDEN,
          "Only the seller or an admin can cancel a preparing order"
        );
      }
    } else if (!actors.isOwner && !sellerAction) {
      throw new AppError(httpStatus.FORBIDDEN, "This is not your order");
    }
  }

  if (status === "delivered" && !isAdmin(role)) {
    if (!opts.deliveryCode || String(opts.deliveryCode) !== String(order.deliveryCode ?? "")) {
      throw new AppError(httpStatus.BAD_REQUEST, "Invalid delivery code");
    }
  }

  order.status = status;
  order.statusHistory.push({ status, at: new Date() });
  if (opts.rider?.name) order.rider = opts.rider;

  if (status === "delivered" && order.paymentMethod === "cash_on_delivery") {
    order.paymentStatus = "paid";
  }
  if (status === "cancelled" || status === "rejected") {
    await attemptRefund(order);
    await restoreStock(order);
  }

  await order.save();
  return sanitizeOrder(order.toObject(), { isOwner: actors.isOwner, role });
};

const assignRider = async (
  userId: string,
  role: string,
  id: string,
  payload: { name?: string; phone?: string; rating?: number }
) => {
  const order = await findOrderOr404(id);
  const actors = await orderActors(order, userId);
  if (!canActAsSeller(actors, role)) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      "Only the seller or an admin can assign a rider"
    );
  }
  if (["delivered", "cancelled", "rejected"].includes(order.status)) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      `Cannot assign a rider to a ${order.status} order`
    );
  }
  // Missing name/phone are filled from the demo rider pool (auto-assign).
  const poolRider = DEMO_RIDERS[randomInt(0, DEMO_RIDERS.length)];
  order.rider = {
    name: payload.name ?? poolRider.name,
    phone: payload.phone ?? poolRider.phone,
    rating: payload.rating ?? poolRider.rating,
  };
  await order.save();
  return sanitizeOrder(order.toObject(), { isOwner: actors.isOwner, role });
};

const addTip = async (userId: string, id: string, amount: number) => {
  const order = await findOrderOr404(id);
  if (String(order.user) !== String(userId)) {
    throw new AppError(httpStatus.FORBIDDEN, "This is not your order");
  }
  if (order.status === "cancelled" || order.status === "rejected") {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      `Cannot tip a ${order.status} order`
    );
  }
  const extra = Math.round(amount);
  if (extra > 0 && order.paymentMethod === "card") {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "Card orders tip through payment: use POST /orders/:id/tip/payment-intent, then confirm-payment"
    );
  }
  order.tip = (order.tip ?? 0) + extra;
  order.total += extra;
  await order.save();
  return normalizeOrder(order.toObject());
};

const cancelOrder = async (userId: string, id: string) => {
  const order = await findOrderOr404(id);
  if (String(order.user) !== String(userId)) {
    throw new AppError(httpStatus.FORBIDDEN, "This is not your order");
  }
  // Customers can only cancel early; later stages go through the
  // seller/admin status flow.
  if (!["placed", "confirmed"].includes(order.status)) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      `Order can no longer be cancelled (status: ${order.status})`
    );
  }
  order.status = "cancelled";
  order.statusHistory.push({ status: "cancelled", at: new Date() });
  await attemptRefund(order);
  await restoreStock(order);
  await order.save();
  return normalizeOrder(order.toObject());
};

const reviewOrder = async (
  userId: string,
  id: string,
  payload: { rating: number; comment?: string }
) => {
  const order = await findOrderOr404(id);
  if (String(order.user) !== String(userId)) {
    throw new AppError(httpStatus.FORBIDDEN, "This is not your order");
  }
  if (order.status !== "delivered") {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "Only delivered orders can be reviewed"
    );
  }
  if (order.review?.rating) {
    throw new AppError(httpStatus.BAD_REQUEST, "This order has already been reviewed");
  }
  order.review = {
    rating: payload.rating,
    comment: payload.comment,
    at: new Date(),
  };
  await order.save();

  // Rolling average per ordered food (each food once, whatever the qty).
  const foodIds = [...new Set(order.items.map((i: any) => String(i.food)))];
  await Promise.all(
    foodIds.map(async (foodId) => {
      const food: any = await FoodItem.findById(foodId);
      if (!food) return;
      const count = food.ratingCount ?? 0;
      food.rating =
        Math.round(((food.rating ?? 0) * count + payload.rating) / (count + 1) * 100) / 100;
      food.ratingCount = count + 1;
      await food.save();
    })
  );
  return normalizeOrder(order.toObject());
};

// ---------------------------------------------------------------- payments

const createPaymentIntent = async (userId: string, id: string) => {
  const order = await findOrderOr404(id);
  if (String(order.user) !== String(userId)) {
    throw new AppError(httpStatus.FORBIDDEN, "This is not your order");
  }
  if (order.paymentMethod !== "card") {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "This order is cash on delivery — no card payment needed"
    );
  }
  if (order.paymentStatus === "paid") {
    throw new AppError(httpStatus.BAD_REQUEST, "This order is already paid");
  }
  if (order.paymentStatus === "refunded" || ["cancelled", "rejected"].includes(order.status)) {
    throw new AppError(httpStatus.BAD_REQUEST, `Cannot pay for a ${order.status} order`);
  }
  const stripe = getStripe();
  const intent = await stripe.paymentIntents.create({
    amount: Math.round(order.total * 100),
    currency: "bdt",
    automatic_payment_methods: { enabled: true },
    metadata: { orderId: String(order._id), userId: String(userId) },
  });
  order.paymentIntentId = intent.id;
  await order.save();
  return { clientSecret: intent.client_secret, paymentIntentId: intent.id };
};

const createTipPaymentIntent = async (userId: string, id: string, amount: number) => {
  const order = await findOrderOr404(id);
  if (String(order.user) !== String(userId)) {
    throw new AppError(httpStatus.FORBIDDEN, "This is not your order");
  }
  if (order.paymentMethod !== "card") {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "Cash on delivery orders tip directly via PATCH /orders/:id/tip"
    );
  }
  if (order.status === "cancelled" || order.status === "rejected") {
    throw new AppError(httpStatus.BAD_REQUEST, `Cannot tip a ${order.status} order`);
  }
  if (order.paymentStatus !== "paid") {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "Pay for this card order before adding an extra tip"
    );
  }
  const tipAmount = Math.round(amount);
  const stripe = getStripe();
  const intent = await stripe.paymentIntents.create({
    amount: Math.round(tipAmount * 100),
    currency: "bdt",
    automatic_payment_methods: { enabled: true },
    metadata: { orderId: String(order._id), userId: String(userId), type: "tip" },
  });
  return { clientSecret: intent.client_secret, paymentIntentId: intent.id };
};

/**
 * Apply a verified-succeeded PaymentIntent to an order. Shared by
 * confirm-payment (primary) and the Stripe webhook. Idempotent:
 * re-applying the same intent never double-charges the tip / re-pays.
 * Caller must have verified the intent with Stripe first.
 */
const applySucceededIntent = async (order: any, intent: Stripe.PaymentIntent) => {
  if (order.status === "cancelled" || order.status === "rejected") {
    // Paid after cancellation (e.g. redirect return / late webhook):
    // refund rather than marking a dead order paid or adding the tip.
    const alreadyRefunded = (
      order.refundedPaymentIntentIds ?? []
    ).includes(intent.id);
    if (!alreadyRefunded) {
      try {
        await getStripe().refunds.create({ payment_intent: intent.id });
        order.refundedPaymentIntentIds = [
          ...(order.refundedPaymentIntentIds ?? []),
          intent.id,
        ];
        if (intent.metadata?.type !== "tip") order.paymentStatus = "refunded";
        order.tipPaymentIntentIds = (order.tipPaymentIntentIds ?? []).filter(
          (id: string) => id !== intent.id
        );
      } catch (err) {
        console.error(
          `Stripe refund of late payment failed for order ${order._id} (PI ${intent.id}):`,
          err
        );
        order.refundPending = true;
        if (
          intent.metadata?.type === "tip" &&
          !(order.tipPaymentIntentIds ?? []).includes(intent.id)
        ) {
          order.tipPaymentIntentIds = [
            ...(order.tipPaymentIntentIds ?? []),
            intent.id,
          ];
        }
      }
      await order.save();
    }
    return order;
  }
  if (intent.metadata?.type === "tip") {
    if ((order.tipPaymentIntentIds ?? []).includes(intent.id)) return order;
    const tipAmount = Math.round(intent.amount / 100);
    order.tip = (order.tip ?? 0) + tipAmount;
    order.total += tipAmount;
    order.tipPaymentIntentIds = [...(order.tipPaymentIntentIds ?? []), intent.id];
  } else {
    order.paymentStatus = "paid";
    order.paymentIntentId = intent.id;
  }
  await order.save();
  return order;
};

const confirmPayment = async (
  userId: string,
  id: string,
  payload: { paymentIntentId: string; type?: "order" | "tip"; amount?: number }
) => {
  const order = await findOrderOr404(id);
  if (String(order.user) !== String(userId)) {
    throw new AppError(httpStatus.FORBIDDEN, "This is not your order");
  }
  const type = payload.type ?? "order";
  if (type === "tip" && !payload.amount) {
    throw new AppError(httpStatus.BAD_REQUEST, "amount is required to confirm a tip payment");
  }

  // Never trust the client: retrieve the intent from Stripe and check
  // status, ownership metadata and amount against the order.
  const stripe = getStripe();
  let intent: Stripe.PaymentIntent;
  try {
    intent = await stripe.paymentIntents.retrieve(payload.paymentIntentId);
  } catch {
    throw new AppError(httpStatus.BAD_REQUEST, "Payment intent not found");
  }
  const expectedAmount =
    type === "tip"
      ? // Tip intents are created for the rounded BDT amount (see above).
        Math.round(Math.round(payload.amount as number) * 100)
      : Math.round(order.total * 100);
  if (
    intent.status !== "succeeded" ||
    intent.metadata?.orderId !== String(order._id) ||
    (intent.metadata?.userId && intent.metadata.userId !== String(userId)) ||
    (type === "tip" && intent.metadata?.type !== "tip") ||
    (type === "order" && intent.metadata?.type === "tip") ||
    intent.amount !== expectedAmount
  ) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "Payment could not be verified for this order"
    );
  }
  const updated = await applySucceededIntent(order, intent);
  return normalizeOrder(updated.toObject());
};

/**
 * Stripe webhook. Signature is verified when STRIPE_WEBHOOK_SECRET is set
 * (raw body is preserved for this route in app.ts). Without a secret the
 * payload is still not trusted: the PaymentIntent is re-retrieved from
 * Stripe and checked before anything is marked paid. confirm-payment
 * remains the primary verification path; this is a safety net for
 * customers who pay but never return to the app.
 */
const handleStripeWebhook = async (rawBody: any, signature?: string) => {
  const stripe = getStripe();
  let event: Stripe.Event;
  if (config.stripe_webhook_secret) {
    try {
      event = stripe.webhooks.constructEvent(
        rawBody,
        signature as string,
        config.stripe_webhook_secret
      );
    } catch {
      throw new AppError(httpStatus.BAD_REQUEST, "Invalid Stripe webhook signature");
    }
  } else {
    try {
      event = Buffer.isBuffer(rawBody) ? JSON.parse(rawBody.toString("utf8")) : rawBody;
    } catch {
      throw new AppError(httpStatus.BAD_REQUEST, "Invalid webhook payload");
    }
  }

  if (event.type === "payment_intent.succeeded") {
    const intentId = (event.data.object as Stripe.PaymentIntent).id;
    // Re-retrieve from Stripe rather than trusting the event payload.
    const intent = await stripe.paymentIntents.retrieve(intentId);
    const orderId = intent.metadata?.orderId;
    if (intent.status === "succeeded" && orderId) {
      const order: any = await Order.findById(orderId);
      if (order) {
        const isTip = intent.metadata?.type === "tip";
        // For order payments the amount must still match the order total.
        if (isTip || intent.amount === Math.round(order.total * 100)) {
          await applySucceededIntent(order, intent);
        }
      }
    }
  }
  return { received: true };
};

export const marketplaceService = {
  getFoods,
  getFoodById,
  createFood,
  updateFoodAvailability,
  placeOrder,
  getMyOrders,
  getSellerOrders,
  getOrderById,
  updateOrderStatus,
  assignRider,
  addTip,
  cancelOrder,
  reviewOrder,
  validateCoupon,
  createPaymentIntent,
  createTipPaymentIntent,
  confirmPayment,
  handleStripeWebhook,
};
