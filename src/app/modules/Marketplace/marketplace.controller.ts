import catchAsync from "../../utils/catchAsync";
import { marketplaceService } from "./marketplace.service";

const uid = (req: any) => req.user?._id ?? req.user?.id;

const getFoods = catchAsync(async (req: any, res) => {
  const result = await marketplaceService.getFoods({
    search: req.query.search as string | undefined,
    category: req.query.category as string | undefined,
    includeUnavailable:
      req.query.includeUnavailable === "true" ||
      req.query.includeUnavailable === "mine",
    viewerId: uid(req) ? String(uid(req)) : undefined,
  });
  res.status(200).json({ success: true, message: "Food items", data: result });
});

const getFoodById = catchAsync(async (req: any, res) => {
  const result = await marketplaceService.getFoodById(req.params.id);
  res.status(200).json({ success: true, message: "Food item", data: result });
});

const createFood = catchAsync(async (req: any, res) => {
  const result = await marketplaceService.createFood(uid(req), req.body);
  res.status(201).json({ success: true, message: "Food item created", data: result });
});

const updateFoodAvailability = catchAsync(async (req: any, res) => {
  const result = await marketplaceService.updateFoodAvailability(
    uid(req),
    req.user?.role,
    req.params.id,
    req.body.isAvailable
  );
  res.status(200).json({ success: true, message: "Food availability updated", data: result });
});

const placeOrder = catchAsync(async (req: any, res) => {
  const result = await marketplaceService.placeOrder(uid(req), req.body);
  res.status(201).json({ success: true, message: "Order placed", data: result });
});

const getMyOrders = catchAsync(async (req: any, res) => {
  const result = await marketplaceService.getMyOrders(uid(req));
  res.status(200).json({ success: true, message: "My orders", data: result });
});

const getSellerOrders = catchAsync(async (req: any, res) => {
  const result = await marketplaceService.getSellerOrders(uid(req), req.user?.role);
  res.status(200).json({ success: true, message: "Seller orders", data: result });
});

const getOrderById = catchAsync(async (req: any, res) => {
  const result = await marketplaceService.getOrderById(uid(req), req.user?.role, req.params.id);
  res.status(200).json({ success: true, message: "Order", data: result });
});

const updateStatus = catchAsync(async (req: any, res) => {
  const result = await marketplaceService.updateOrderStatus(
    uid(req),
    req.user?.role,
    req.params.id,
    req.body.status,
    { deliveryCode: req.body.deliveryCode, rider: req.body.rider }
  );
  res.status(200).json({ success: true, message: "Order status updated", data: result });
});

const assignRider = catchAsync(async (req: any, res) => {
  const result = await marketplaceService.assignRider(
    uid(req),
    req.user?.role,
    req.params.id,
    req.body ?? {}
  );
  res.status(200).json({ success: true, message: "Rider assigned", data: result });
});

const addTip = catchAsync(async (req: any, res) => {
  const result = await marketplaceService.addTip(uid(req), req.params.id, req.body.amount);
  res.status(200).json({ success: true, message: "Tip added — thank you!", data: result });
});

const cancelOrder = catchAsync(async (req: any, res) => {
  const result = await marketplaceService.cancelOrder(uid(req), req.params.id);
  res.status(200).json({ success: true, message: "Order cancelled", data: result });
});

const reviewOrder = catchAsync(async (req: any, res) => {
  const result = await marketplaceService.reviewOrder(uid(req), req.params.id, req.body);
  res.status(200).json({ success: true, message: "Review submitted — thank you!", data: result });
});

const validateCoupon = catchAsync(async (req: any, res) => {
  const result = await marketplaceService.validateCoupon(req.body);
  res.status(200).json({
    success: true,
    message: result.message,
    data: result,
  });
});

const createPaymentIntent = catchAsync(async (req: any, res) => {
  const result = await marketplaceService.createPaymentIntent(uid(req), req.params.id);
  res.status(200).json({ success: true, message: "Payment intent created", data: result });
});

const createTipPaymentIntent = catchAsync(async (req: any, res) => {
  const result = await marketplaceService.createTipPaymentIntent(
    uid(req),
    req.params.id,
    req.body.amount
  );
  res.status(200).json({ success: true, message: "Tip payment intent created", data: result });
});

const confirmPayment = catchAsync(async (req: any, res) => {
  const result = await marketplaceService.confirmPayment(uid(req), req.params.id, req.body);
  res.status(200).json({ success: true, message: "Payment confirmed", data: result });
});

// No auth: Stripe calls this. Raw body preserved in app.ts for signature checks.
const stripeWebhook = catchAsync(async (req: any, res) => {
  const result = await marketplaceService.handleStripeWebhook(
    req.body,
    req.headers["stripe-signature"] as string | undefined
  );
  res.status(200).json({ success: true, message: "Webhook received", data: result });
});

export const marketplaceController = {
  getFoods,
  getFoodById,
  createFood,
  updateFoodAvailability,
  placeOrder,
  getMyOrders,
  getSellerOrders,
  getOrderById,
  updateStatus,
  assignRider,
  addTip,
  cancelOrder,
  reviewOrder,
  validateCoupon,
  createPaymentIntent,
  createTipPaymentIntent,
  confirmPayment,
  stripeWebhook,
};
