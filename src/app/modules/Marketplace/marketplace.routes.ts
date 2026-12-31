import { Router } from "express";
import auth from "../../middleware/auth";
import validateRequest from "../../middleware/validateRequest";
import { marketplaceController } from "./marketplace.controller";
import { marketplaceValidation } from "./marketplace.validation";

const router = Router();

// Public catalogue
router.get("/foods", marketplaceController.getFoods);
router.get("/foods/:id", marketplaceController.getFoodById);
// Seller/admin creates a listing (any logged-in user can sell for now)
router.post(
  "/foods",
  auth(),
  validateRequest(marketplaceValidation.createFood),
  marketplaceController.createFood
);

// Orders
router.post(
  "/orders",
  auth(),
  validateRequest(marketplaceValidation.placeOrder),
  marketplaceController.placeOrder
);
router.get("/orders/my", auth(), marketplaceController.getMyOrders);
router.get("/orders/:id", auth(), marketplaceController.getOrderById);
// Status advance: authenticated; service restricts to order owner or admin.
// TODO: restrict to admin/seller/rider roles once a rider/seller app exists.
router.patch(
  "/orders/:id/status",
  auth(),
  validateRequest(marketplaceValidation.updateStatus),
  marketplaceController.updateStatus
);
router.patch(
  "/orders/:id/tip",
  auth(),
  validateRequest(marketplaceValidation.addTip),
  marketplaceController.addTip
);
router.post("/orders/:id/cancel", auth(), marketplaceController.cancelOrder);

export const marketplaceRoutes = router;
