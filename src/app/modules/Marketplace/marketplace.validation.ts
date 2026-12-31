import { z } from "zod";
import { ORDER_STATUSES } from "./marketplace.interface";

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
    phone: z.string().optional().default(""),
    // Tip is an amount in BDT chosen by the customer; totals are computed server-side.
    tip: z.number().min(0).max(100000).optional().default(0),
  }),
});

const updateStatus = z.object({
  body: z.object({
    status: z.enum(ORDER_STATUSES as [string, ...string[]]),
    rider: z
      .object({
        name: z.string().min(1),
        phone: z.string().optional().default(""),
        rating: z.number().min(0).max(5).optional().default(4.8),
      })
      .optional(),
  }),
});

const addTip = z.object({
  body: z.object({
    amount: z.number().positive("Tip amount must be positive").max(100000),
  }),
});

export const marketplaceValidation = { createFood, placeOrder, updateStatus, addTip };
