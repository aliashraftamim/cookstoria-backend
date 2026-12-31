import catchAsync from "../../utils/catchAsync";
import { marketplaceService } from "./marketplace.service";

const uid = (req: any) => req.user?._id ?? req.user?.id;

const getFoods = catchAsync(async (req: any, res) => {
  const result = await marketplaceService.getFoods({
    search: req.query.search as string | undefined,
    category: req.query.category as string | undefined,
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

const placeOrder = catchAsync(async (req: any, res) => {
  const result = await marketplaceService.placeOrder(uid(req), req.body);
  res.status(201).json({ success: true, message: "Order placed", data: result });
});

const getMyOrders = catchAsync(async (req: any, res) => {
  const result = await marketplaceService.getMyOrders(uid(req));
  res.status(200).json({ success: true, message: "My orders", data: result });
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
    req.body.rider
  );
  res.status(200).json({ success: true, message: "Order status updated", data: result });
});

const addTip = catchAsync(async (req: any, res) => {
  const result = await marketplaceService.addTip(uid(req), req.params.id, req.body.amount);
  res.status(200).json({ success: true, message: "Tip added — thank you!", data: result });
});

const cancelOrder = catchAsync(async (req: any, res) => {
  const result = await marketplaceService.cancelOrder(uid(req), req.params.id);
  res.status(200).json({ success: true, message: "Order cancelled", data: result });
});

export const marketplaceController = {
  getFoods,
  getFoodById,
  createFood,
  placeOrder,
  getMyOrders,
  getOrderById,
  updateStatus,
  addTip,
  cancelOrder,
};
