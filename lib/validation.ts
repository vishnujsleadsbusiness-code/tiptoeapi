import { z } from "zod";
import { ID_PATTERN } from "./collections";
import { ORDER_STATUSES, PAYMENT_METHODS } from "./types";

export const idSchema = z.string().regex(ID_PATTERN, "Invalid id");

/** A record sent by the admin panel: any fields, but it must have a valid id. */
export const docSchema = z.looseObject({ id: idSchema });

export const patchSchema = z.object({
  /** Fields to change. */
  set: z.record(z.string(), z.unknown()),
  /** Optional fields to clear. */
  unset: z.array(z.string()).optional(),
});

export const idsSchema = z.object({ ids: z.array(idSchema).max(5000) });

const money = z.number();

export const stockAdjustSchema = z.object({
  adjustments: z
    .array(
      z.object({
        productId: idSchema,
        variantKind: z.enum(["size", "color"]),
        variantKey: z.string().min(1).max(80),
        /** Colour, for products with stock per size + colour (variantKey is then the size). */
        color: z.string().min(1).max(80).optional(),
        type: z.enum(["add", "remove", "set"]),
        quantity: z.number().int().min(0).max(1_000_000),
        reason: z.string().max(500),
      }),
    )
    .min(1)
    .max(500),
});

export const orderStatusSchema = z.object({
  status: z.enum(ORDER_STATUSES),
  note: z.string().max(1000).optional(),
});

export const posSaleSchema = z.object({
  lines: z
    .array(
      z.object({
        productId: idSchema,
        size: z.string().min(1).max(40),
        color: z.string().min(1).max(80),
        quantity: z.number().int().min(1).max(10_000),
        unitPrice: money.min(0),
      }),
    )
    .min(1, "The cart is empty"),
  customer: z.object({ id: z.string().min(1).max(64), name: z.string().max(200), email: z.string().max(200), phone: z.string().max(40) }),
  subtotal: money,
  discount: money,
  couponCode: z.string().max(60).optional(),
  tax: money,
  total: money.min(0),
  roundOff: money,
  gstRate: money.optional(),
  paymentMethod: z.enum(PAYMENT_METHODS),
  tendered: money.min(0).optional(),
  reference: z.string().max(200).optional(),
  note: z.string().max(1000).optional(),
});

export const collectSchema = z.object({
  amount: money.positive("Enter an amount above zero"),
  method: z.enum(PAYMENT_METHODS),
  reference: z.string().max(200).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().min(1, "Enter your email").max(200),
  password: z.string().min(1, "Enter your password").max(200),
  remember: z.boolean().optional(),
});
