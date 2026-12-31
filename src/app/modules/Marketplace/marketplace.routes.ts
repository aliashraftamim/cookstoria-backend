import { Router } from "express";
import auth, { optionalAuth } from "../../middleware/auth";
import validateRequest from "../../middleware/validateRequest";
import { marketplaceController } from "./marketplace.controller";
import { marketplaceValidation } from "./marketplace.validation";

const router = Router();

// Public catalogue
// optionalAuth: seller menu passes ?includeUnavailable=true to also
// see its own unavailable foods (never anyone else's).
router.get("/foods", optionalAuth, marketplaceController.getFoods);
router.get("/foods/:id", marketplaceController.getFoodById);
// Seller/admin creates a listing (any logged-in user can sell for now)
router.post(
  "/foods",
  auth(),
  validateRequest(marketplaceValidation.createFood),
  marketplaceController.createFood
);
router.patch(
  "/foods/:id/availability",
  auth(),
  validateRequest(marketplaceValidation.updateAvailability),
  marketplaceController.updateFoodAvailability
);

// Coupons
router.post(
  "/coupons/validate",
  auth(),
  validateRequest(marketplaceValidation.validateCoupon),
  marketplaceController.validateCoupon
);

// Stripe webhook (no auth — Stripe is the caller; signature verified in service)
router.post("/stripe-webhook", marketplaceController.stripeWebhook);

// Orders
router.post(
  "/orders",
  auth(),
  validateRequest(marketplaceValidation.placeOrder),
  marketplaceController.placeOrder
);
router.get("/orders/my", auth(), marketplaceController.getMyOrders);
router.get("/orders/seller", auth(), marketplaceController.getSellerOrders);
router.get("/orders/:id", auth(), marketplaceController.getOrderById);
// Status advance: authenticated; service enforces the transition map and
// per-status role checks (seller/admin, rider steps simulated, delivery
// requires the customer's deliveryCode unless admin).
router.patch(
  "/orders/:id/status",
  auth(),
  validateRequest(marketplaceValidation.updateStatus),
  marketplaceController.updateStatus
);
router.patch(
  "/orders/:id/assign-rider",
  auth(),
  validateRequest(marketplaceValidation.assignRider),
  marketplaceController.assignRider
);
router.patch(
  "/orders/:id/tip",
  auth(),
  validateRequest(marketplaceValidation.addTip),
  marketplaceController.addTip
);
router.post("/orders/:id/cancel", auth(), marketplaceController.cancelOrder);
router.post(
  "/orders/:id/review",
  auth(),
  validateRequest(marketplaceValidation.reviewOrder),
  marketplaceController.reviewOrder
);

// Stripe card payments
router.post(
  "/orders/:id/payment-intent",
  auth(),
  marketplaceController.createPaymentIntent
);
router.post(
  "/orders/:id/tip/payment-intent",
  auth(),
  validateRequest(marketplaceValidation.tipPaymentIntent),
  marketplaceController.createTipPaymentIntent
);
router.post(
  "/orders/:id/confirm-payment",
  auth(),
  validateRequest(marketplaceValidation.confirmPayment),
  marketplaceController.confirmPayment
);

export const marketplaceRoutes = router;
