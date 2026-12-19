/**
 * Actions that change several records at once. Each one runs in a single database transaction:
 * the stock, the order, the history and the activity log are saved together, or not at all.
 * The logic matches what the admin panel used to do in the browser (src/store/actions.ts).
 */
import { db } from "../db";
import { ApiError } from "../http";
import type { Coupon, Customer, Order, OrderItem, OrderStatus, PaymentMethod, PaymentStatus, Product, StockAdjustmentType, StoreSettings } from "../types";
import { ChangeSet, applyStock, isTotalOnlyStock, lowStockNotice, money, round2, uid } from "./shared";

/* ---------------- Inventory ---------------- */

export interface StockAdjustmentInput {
  productId: string;
  variantKind: "total" | "size" | "color";
  variantKey: string;
  /** Colour, for products with stock per size + colour (variantKey is then the size). */
  color?: string;
  type: StockAdjustmentType;
  quantity: number;
  reason: string;
}

export async function adjustStock(inputs: StockAdjustmentInput[], by: string) {
  return db().transaction(async (tx) => {
    const at = new Date().toISOString();
    const changes = new ChangeSet();
    const products = new Map<string, Product>();
    for (const id of new Set(inputs.map((i) => i.productId))) {
      const p = await tx.get<Product>("products", id);
      if (!p) throw new ApiError(404, "Product not found");
      products.set(id, p);
    }
    const results: { productId: string; before: number; after: number }[] = [];
    for (const i of inputs) {
      const r = applyStock(changes, products.get(i.productId)!, { ...i, by, at });
      products.set(i.productId, r.product);
      results.push({ productId: i.productId, before: r.before, after: r.after });
      const delta = r.after - r.before;
      const targetLabel = i.variantKind === "total" ? "total stock" : `${i.variantKind} ${i.variantKey}${i.color ? ` · ${i.color}` : ""}`;
      changes.activity(
        "inventory",
        `Stock ${delta >= 0 ? "increased" : "reduced"} for “${r.product.name}” (${targetLabel}: ${r.before} → ${r.after})`,
        at,
      );
    }
    for (const p of products.values()) {
      changes.put("products", p);
      lowStockNotice(changes, p, at);
    }
    await changes.save(tx);
    return { results, changes: changes.toJSON() };
  });
}

/* ---------------- Orders ---------------- */

const STATUS_NOTES: Record<OrderStatus, string> = {
  Pending: "Order marked as pending",
  Confirmed: "Order confirmed by admin",
  Processing: "Order is being packed",
  Shipped: "Shipment handed to courier partner",
  "Out for Delivery": "Out for delivery",
  Delivered: "Delivered to customer",
  Cancelled: "Order cancelled by admin",
  Returned: "Return received and processed",
};

export async function updateOrderStatus(orderId: string, status: OrderStatus, note: string | undefined, by: string) {
  return db().transaction(async (tx) => {
    const order = await tx.get<Order>("orders", orderId);
    if (!order) throw new ApiError(404, "Order not found");
    if (order.status === status) return { changed: false, changes: {} };

    const restock =
      (status === "Cancelled" || status === "Returned") && order.status !== "Cancelled" && order.status !== "Returned";
    const products = new Map<string, Product>();
    if (restock) {
      for (const id of new Set(order.items.map((it) => it.productId))) {
        const p = await tx.get<Product>("products", id);
        if (p) products.set(id, p);
      }
    }

    const at = new Date().toISOString();
    const changes = new ChangeSet();
    let paymentStatus: PaymentStatus = order.paymentStatus;
    if (status === "Delivered" && order.paymentMethod === "COD") paymentStatus = "Paid";
    if (status === "Cancelled") paymentStatus = order.paymentStatus === "Paid" ? "Refunded" : "Failed";
    if (status === "Returned") paymentStatus = "Refunded";

    const next: Order = {
      ...order,
      status,
      paymentStatus,
      timeline: [...order.timeline, { status, date: at, note: note?.trim() || STATUS_NOTES[status] }],
    };
    if ("updatedAt" in order) next.updatedAt = at;
    changes.put("orders", next);

    // Put the pairs back on the shelf when an order is cancelled or returned.
    for (const it of restock ? order.items : []) {
      const p = products.get(it.productId);
      if (!p) continue;
      const reason = `Restocked from ${status.toLowerCase()} order ${order.number}`;
      if ((!it.size && !it.color) || (isTotalOnlyStock(p) && p.sizes.length === 0 && p.colors.length === 0)) {
        const r = applyStock(changes, p, { variantKind: "total", variantKey: "", type: "add", quantity: it.quantity, reason, by, at });
        products.set(p.id, r.product);
        changes.activity("inventory", `Stock increased for “${p.name}” (total stock: ${r.before} → ${r.after})`, at);
        continue;
      }
      if (it.size && p.sizes.includes(it.size)) {
        const hasColors = !!p.variantStock && Object.keys(p.variantStock[it.size] ?? {}).length > 0;
        if (hasColors && (!it.color || !p.colors.some((c) => c.name === it.color))) continue;
        const r = applyStock(changes, p, {
          variantKind: "size",
          variantKey: it.size,
          color: hasColors ? it.color : undefined,
          type: "add",
          quantity: it.quantity,
          reason,
          by,
          at,
        });
        products.set(p.id, r.product);
        changes.activity("inventory", `Stock increased for “${p.name}” (size ${it.size}: ${r.before} → ${r.after})`, at);
        continue;
      }
      if (!it.size && it.color && p.colors.some((c) => c.name === it.color)) {
        const r = applyStock(changes, p, { variantKind: "color", variantKey: it.color, type: "add", quantity: it.quantity, reason, by, at });
        products.set(p.id, r.product);
        changes.activity("inventory", `Stock increased for “${p.name}” (color ${it.color}: ${r.before} → ${r.after})`, at);
        continue;
      }
      if (isTotalOnlyStock(p)) {
        const r = applyStock(changes, p, { variantKind: "total", variantKey: "", type: "add", quantity: it.quantity, reason, by, at });
        products.set(p.id, r.product);
        changes.activity("inventory", `Stock increased for “${p.name}” (total stock: ${r.before} → ${r.after})`, at);
      }
    }
    for (const p of products.values()) changes.put("products", p);

    changes.activity("order", `Order ${order.number} status changed to ${status}`, at);
    await changes.save(tx);
    return { changed: true, changes: changes.toJSON() };
  });
}

/* ---------------- Point of sale ---------------- */

export interface PosSaleInput {
  lines: { productId: string; size: string; color: string; quantity: number; unitPrice: number }[];
  customer: { id: string; name: string; email: string; phone: string };
  subtotal: number;
  discount: number;
  couponCode?: string;
  tax: number;
  total: number;
  roundOff: number;
  gstRate?: number;
  paymentMethod: PaymentMethod;
  tendered?: number;
  reference?: string;
  note?: string;
}

const ORDER_PREFIX = "SV-";
const numberOf = (n: string) => Number(/(\d+)$/.exec(n)?.[1] ?? 0);

/** Highest bill number already used; only needed once, before the counter exists. */
async function highestOrderNumber() {
  const orders = await db().list<Order>("orders");
  return orders.reduce((m, o) => Math.max(m, numberOf(o.number)), 10000);
}

export async function completePosSale(input: PosSaleInput, cashier: string) {
  if (!input.lines.length) throw new ApiError(400, "The cart is empty");
  const paid = input.tendered !== undefined ? Math.max(0, Math.min(input.tendered, input.total)) : input.total;
  const balance = round2(input.total - paid);
  const startFrom = (await db().getMeta<{ orderNumber?: number }>("counters"))?.orderNumber ?? (await highestOrderNumber());

  return db().transaction(async (tx) => {
    // ---- reads ----
    if (balance > 0) {
      const c = await tx.get<Customer>("customers", input.customer.id);
      if (!c) throw new ApiError(400, "Attach a customer to keep a pending balance");
    }
    const need = new Map<string, { total: number; size: Map<string, number>; color: Map<string, number>; variant: Map<string, { size: string; color: string; q: number }> }>();
    for (const l of input.lines) {
      const n = need.get(l.productId) ?? { total: 0, size: new Map(), color: new Map(), variant: new Map() };
      n.total += l.quantity;
      if (l.size) n.size.set(l.size, (n.size.get(l.size) ?? 0) + l.quantity);
      if (l.color) n.color.set(l.color, (n.color.get(l.color) ?? 0) + l.quantity);
      const vk = `${l.size}\u0001${l.color}`;
      n.variant.set(vk, { size: l.size, color: l.color, q: (n.variant.get(vk)?.q ?? 0) + l.quantity });
      need.set(l.productId, n);
    }
    const products = new Map<string, Product>();
    for (const pid of need.keys()) {
      const p = await tx.get<Product>("products", pid);
      if (!p) throw new ApiError(409, "A product in the cart no longer exists");
      products.set(pid, p);
    }
    const counter = await tx.getMeta<{ orderNumber?: number }>("counters");
    const settings = await tx.getMeta<StoreSettings>("settings");
    const coupons = input.couponCode ? await tx.find<Coupon>("coupons", "code", input.couponCode) : [];

    // ---- checks: stock may have changed since the item was added to the bill ----
    for (const [pid, n] of need) {
      const p = products.get(pid)!;
      const totalOnly = (!p.sizes.length && !p.colors.length) || isTotalOnlyStock(p) || [...n.variant.values()].every((v) => !v.size && !v.color);
      if (totalOnly) {
        if (p.stock < n.total) throw new ApiError(409, `Only ${p.stock} left of ${p.name}`);
        continue;
      }
      if (p.variantStock) {
        for (const { size, color, q } of n.variant.values()) {
          if (size && color && Object.keys(p.variantStock[size] ?? {}).length > 0) {
            const left = p.variantStock[size]?.[color] ?? 0;
            if (left < q) throw new ApiError(409, `Only ${left} left of ${p.name} in size ${size}, ${color}`);
          } else if (size) {
            const left = p.sizeStock[size] ?? 0;
            if (left < q) throw new ApiError(409, `Only ${left} left of ${p.name} in size ${size}`);
          } else if (color) {
            const left = p.colorStock[color] ?? 0;
            if (left < q) throw new ApiError(409, `Only ${left} left of ${p.name} in ${color}`);
          }
        }
        continue;
      }
      for (const [size, q] of n.size)
        if ((p.sizeStock[size] ?? 0) < q) throw new ApiError(409, `Only ${p.sizeStock[size] ?? 0} left of ${p.name} in size ${size}`);
      for (const [color, q] of n.color)
        if ((p.colorStock[color] ?? 0) < q) throw new ApiError(409, `Only ${p.colorStock[color] ?? 0} left of ${p.name} in ${color}`);
    }

    // ---- writes ----
    const now = new Date().toISOString();
    const changes = new ChangeSet();
    const seq = Math.max(counter?.orderNumber ?? 0, startFrom) + 1;
    const number = `${ORDER_PREFIX}${seq}`;
    await tx.setMeta("counters", { ...(counter ?? {}), orderNumber: seq });

    for (const [pid, n] of need) {
      const p = products.get(pid)!;
      const totalOnly = (!p.sizes.length && !p.colors.length) || isTotalOnlyStock(p) || [...n.variant.values()].every((v) => !v.size && !v.color);
      if (totalOnly) {
        const cur = applyStock(changes, p, { variantKind: "total", variantKey: "", type: "remove", quantity: n.total, reason: `POS sale ${number}`, by: cashier, at: now }).product;
        const next: Product = { ...cur, sold: (p.sold ?? 0) + n.total };
        if ("updatedAt" in p) next.updatedAt = now;
        changes.put("products", next);
        lowStockNotice(changes, next, now, " after a store sale");
        continue;
      }
      if (p.variantStock) {
        let cur = p;
        let units = 0;
        for (const { size, color, q } of n.variant.values()) {
          if (size && color && Object.keys(cur.variantStock?.[size] ?? {}).length > 0) {
            cur = applyStock(changes, cur, { variantKind: "size", variantKey: size, color, type: "remove", quantity: q, reason: `POS sale ${number}`, by: cashier, at: now }).product;
          } else if (size) {
            cur = applyStock(changes, cur, { variantKind: "size", variantKey: size, type: "remove", quantity: q, reason: `POS sale ${number}`, by: cashier, at: now }).product;
          } else if (color) {
            cur = applyStock(changes, cur, { variantKind: "color", variantKey: color, type: "remove", quantity: q, reason: `POS sale ${number}`, by: cashier, at: now }).product;
          }
          units += q;
        }
        const next: Product = { ...cur, sold: (p.sold ?? 0) + units };
        if ("updatedAt" in p) next.updatedAt = now;
        changes.put("products", next);
        lowStockNotice(changes, next, now, " after a store sale");
        continue;
      }
      if (p.sizes.length === 0 && p.colors.length > 0) {
        let cur = p;
        let units = 0;
        for (const [color, q] of n.color) {
          cur = applyStock(changes, cur, { variantKind: "color", variantKey: color, type: "remove", quantity: q, reason: `POS sale ${number}`, by: cashier, at: now }).product;
          units += q;
        }
        const next: Product = { ...cur, sold: (p.sold ?? 0) + units };
        if ("updatedAt" in p) next.updatedAt = now;
        changes.put("products", next);
        lowStockNotice(changes, next, now, " after a store sale");
        continue;
      }
      const sizeStock = { ...p.sizeStock };
      const colorStock = { ...p.colorStock };
      let units = 0;
      for (const [size, q] of n.size) {
        const before = sizeStock[size] ?? 0;
        sizeStock[size] = before - q;
        units += q;
        changes.put("stock-history", {
          id: uid("stk_"),
          productId: pid,
          productName: p.name,
          sku: p.sku,
          variant: `Size ${size}`,
          type: "remove",
          quantity: q,
          before,
          after: sizeStock[size],
          reason: `POS sale ${number}`,
          by: cashier,
          createdAt: now,
        });
      }
      for (const [color, q] of n.color) colorStock[color] = Math.max(0, (colorStock[color] ?? 0) - q);
      const stock = Object.values(sizeStock).reduce((a, b) => a + b, 0);
      const next: Product = { ...p, sizeStock, colorStock, stock, sold: (p.sold ?? 0) + units };
      if ("updatedAt" in p) next.updatedAt = now;
      changes.put("products", next);
      lowStockNotice(changes, next, now, " after a store sale");
    }

    const coupon = coupons[0];
    if (coupon) {
      const next: Coupon = { ...coupon, usedCount: (coupon.usedCount ?? 0) + 1 };
      if ("updatedAt" in coupon) next.updatedAt = now;
      changes.put("coupons", next);
    }

    const items: OrderItem[] = input.lines.map((l) => {
      const p = products.get(l.productId)!;
      return { productId: p.id, name: p.name, sku: p.sku, image: p.thumbnail, size: l.size, color: l.color, quantity: l.quantity, price: l.unitPrice, cost: p.costPrice };
    });
    const order: Order = {
      id: uid("ord_"),
      number,
      customerId: input.customer.id,
      customerName: input.customer.name,
      customerEmail: input.customer.email,
      customerPhone: input.customer.phone,
      shippingAddress: { line1: `In-store purchase · ${settings?.store?.name ?? "TIPTOE"}`, city: "", state: "", pincode: "", country: "India" },
      items,
      subtotal: input.subtotal,
      discount: input.discount,
      tax: input.tax,
      shipping: 0,
      total: input.total,
      couponCode: input.couponCode,
      paymentMethod: input.paymentMethod,
      paymentStatus: balance > 0 ? "Pending" : "Paid",
      status: "Delivered",
      timeline: [
        {
          status: "Delivered",
          date: now,
          note: `Sold in store (POS) by ${cashier}${balance > 0 ? ` · ${money(paid)} paid, ${money(balance)} pending` : ""}`,
        },
      ],
      notes: input.note?.trim() || undefined,
      channel: "pos",
      pos: {
        cashier,
        tendered: input.tendered,
        change: input.tendered !== undefined ? Math.max(0, round2(input.tendered - input.total)) : undefined,
        reference: input.reference?.trim() || undefined,
        roundOff: input.roundOff || undefined,
        gstRate: input.gstRate,
        paid: balance > 0 ? paid : undefined,
        balance: balance > 0 ? balance : undefined,
      },
      createdAt: now,
    };
    changes.put("orders", order);
    changes.activity(
      "order",
      `POS sale ${number} · ${items.reduce((a, i) => a + i.quantity, 0)} items paid by ${input.paymentMethod}${balance > 0 ? ` · ${money(balance)} pending from ${input.customer.name}` : ""}`,
      now,
    );
    await changes.save(tx);
    return { order: JSON.parse(JSON.stringify(order)) as Order, changes: changes.toJSON() };
  });
}

/* ---------------- Pending balances ---------------- */

export async function collectBalance(customerId: string, amount: number, method: PaymentMethod, reference: string | undefined, by: string) {
  if (!Number.isFinite(amount) || amount <= 0) throw new ApiError(400, "Enter an amount above zero");
  return db().transaction(async (tx) => {
    const all = await tx.find<Order>("orders", "customerId", customerId);
    const customer = await tx.get<Customer>("customers", customerId);
    const pending = all
      .filter((o) => o.status !== "Cancelled" && o.status !== "Returned" && (o.pos?.balance ?? 0) > 0)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const owed = round2(pending.reduce((a, o) => a + (o.pos?.balance ?? 0), 0));
    if (owed <= 0) throw new ApiError(400, "Nothing is pending for this customer");
    if (round2(amount) > owed) throw new ApiError(400, `Only ${money(owed)} is pending`);

    const now = new Date().toISOString();
    const changes = new ChangeSet();
    let left = round2(amount);
    let settled = 0;
    for (const o of pending) {
      if (left <= 0) break;
      const bal = o.pos!.balance!;
      const take = round2(Math.min(bal, left));
      left = round2(left - take);
      const newBal = round2(bal - take);
      if (newBal <= 0) settled += 1;
      changes.put("orders", {
        ...o,
        paymentStatus: newBal > 0 ? "Pending" : "Paid",
        pos: {
          ...o.pos!,
          paid: round2((o.pos!.paid ?? o.total - bal) + take),
          balance: newBal > 0 ? newBal : 0,
          collections: [...(o.pos!.collections ?? []), { amount: take, method, reference: reference?.trim() || undefined, by, at: now }],
        },
        updatedAt: now,
      });
    }
    const remaining = round2(owed - amount);
    changes.activity(
      "order",
      `Collected ${money(amount)} by ${method} from ${customer?.name ?? "customer"}${remaining > 0 ? ` · ${money(remaining)} still pending` : " · balance cleared"}`,
      now,
    );
    await changes.save(tx);
    return { applied: round2(amount), remaining, settled, changes: changes.toJSON() };
  });
}
