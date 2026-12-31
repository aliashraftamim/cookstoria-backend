import { z } from "zod";
import { ORDER_STATUSES } from "./marketplace.interface";

const rider = z.object({
  name: z.string().min(1),
  phone: z.string().optional().default(""),
  rating: z.number().min(0).max(5).optional(),
});

const createFood = z.object({
  body: z.object({
    name: z.string().min(1, "Name is required"),
    description: z.string().optional().default(""),
    price: z.number().min(0, "Price must be positive"),
    category: z.string().min(1, "Category is required"),
    kitchenName: z.string().min(1, "Kitchen name is required"),
    image: z.string().optional(),
    rating: z.number().min(0).max(5).optional(),
    prepTimeMins: z.number().int().min(1).optional(),
    isAvailable: z.boolean().optional(),
    // null / omitted = unlimited stock
    stock: z.number().int().min(0).nullable().optional(),
    tags: z.array(z.string()).optional(),
  }),
});

const placeOrder = z.object({
  body: z.object({
    items: z
      .array(
        z.object({
          foodId: z.string().min(1),
          qty: z.number().int().min(1).max(50),
        })
      )
      .min(1, "At least one item is required"),
    deliveryAddress: z.string().min(3, "Delivery address is required"),
    deliveryInstructions: z.string().max(500).optional(),
    phone: z.string().optional().default(""),
    // Tip is an amount in BDT chosen by the customer; totals are computed server-side.
    tip: z.number().min(0).max(100000).optional().default(0),
    paymentMethod: z
      .enum(["cash_on_delivery", "card"])
      .optional()
      .default("cash_on_delivery"),
    couponCode: z.string().trim().max(50).optional(),
  }),
});

const updateStatus = z.object({
  body: z.object({
    status: z.enum(ORDER_STATUSES as [string, ...string[]]),
    // Required (and checked server-side) when status === "delivered",
    // unless the caller is an admin. Accept a number too and normalise.
    deliveryCode: z
      .union([z.string(), z.number()])
      .transform((v) => String(v).padStart(4, "0"))
      .optional(),
    rider: rider.optional(),
  }),
});

const addTip = z.object({
  body: z.object({
    // 0 is allowed as a no-op (also on card orders, which otherwise must
    // tip through the Stripe tip payment-intent flow).
    amount: z.number().min(0).max(100000),
  }),
});

const assignRider = z.object({
  body: z
    .object({
      name: z.string().min(1).optional(),
      phone: z.string().min(1).optional(),
      rating: z.number().min(0).max(5).optional(),
    })
    .optional()
    .default({}),
});

const updateAvailability = z.object({
  body: z.object({
    isAvailable: z.boolean(),
  }),
});

const validateCoupon = z.object({
  body: z.object({
    code: z.string().trim().min(1, "Coupon code is required"),
    subtotal: z.number().min(0),
  }),
});

const reviewOrder = z.object({
  body: z.object({
    rating: z.number().min(1).max(5),
    comment: z.string().trim().max(1000).optional(),
  }),
});

const confirmPayment = z.object({
  body: z.object({
    paymentIntentId: z.string().min(1, "paymentIntentId is required"),
    type: z.enum(["order", "tip"]).optional().default("order"),
    // Required when type === "tip": the tip amount in BDT being confirmed.
    amount: z.number().positive().max(100000).optional(),
  }),
});

const tipPaymentIntent = z.object({
  body: z.object({
    amount: z.number().positive("Tip amount must be positive").max(100000),
  }),
});

export const marketplaceValidation = {
  createFood,
  placeOrder,
  updateStatus,
  addTip,
  assignRider,
  updateAvailability,
  validateCoupon,
  reviewOrder,
  confirmPayment,
  tipPaymentIntent,
};
