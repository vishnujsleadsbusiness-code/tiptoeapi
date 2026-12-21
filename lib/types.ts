/** Shared data shapes. Kept in step with the admin panel's src/types/index.ts. */
export type ID = string;

export interface BaseEntity {
  id: ID;
  createdAt: string;
  updatedAt?: string;
}

/* ---------- Catalog ---------- */

export type Gender = "Men" | "Women" | "Unisex" | "Kids";
export type ProductStatus = "draft" | "published";

export interface ColorOption {
  name: string;
  hex: string;
}

export interface Model3D {
  name: string;
  url: string;
  size?: number;
}

export interface Product extends BaseEntity {
  name: string;
  slug: string;
  sku: string;
  brandId: ID;
  categoryId: ID;
  description: string;
  /** Sale price (MRP). */
  price: number;
  discountPrice?: number | null;
  /** Original (purchase) price per pair: what the shop paid. Used for profit. */
  costPrice: number;
  taxPercent: number;
  images: string[];
  thumbnail: string;
  model3d?: Model3D | null;
  sizes: string[];
  colors: ColorOption[];
  sizeStock: Record<string, number>;
  colorStock: Record<string, number>;
  /** Stock per size and colour together ({ "8": { Red: 5 } }). sizeStock, colorStock and stock are its totals. Older products don't have it. */
  variantStock?: Record<string, Record<string, number>>;
  stock: number;
  lowStockThreshold: number;
  material: string;
  gender: Gender;
  shoeType: string;
  status: ProductStatus;
  active: boolean;
  featured: boolean;
  newArrival: boolean;
  bestSeller: boolean;
  sold: number;
  rating: number;
}

export interface Category extends BaseEntity {
  name: string;
  slug: string;
  description: string;
  image: string;
  active: boolean;
}

export interface Brand extends BaseEntity {
  name: string;
  slug: string;
  logo: string;
  description: string;
  website?: string;
  country?: string;
  active: boolean;
}

/* ---------- Inventory ---------- */

export type StockAdjustmentType = "add" | "remove" | "set";

export interface StockHistoryEntry {
  id: ID;
  productId: ID;
  productName: string;
  sku: string;
  variant: string; // "Size 9", "Color Black", "All"
  type: StockAdjustmentType;
  quantity: number;
  before: number;
  after: number;
  reason: string;
  by: string;
  createdAt: string;
}

/* ---------- Orders ---------- */

export const ORDER_STATUSES = [
  "Pending",
  "Confirmed",
  "Processing",
  "Shipped",
  "Out for Delivery",
  "Delivered",
  "Cancelled",
  "Returned",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_METHODS = ["UPI", "Card", "Net Banking", "Wallet", "COD", "Cash"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_STATUSES = ["Paid", "Pending", "Failed", "Refunded"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export interface Address {
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
}

export interface OrderItem {
  productId: ID;
  name: string;
  sku: string;
  image: string;
  size: string;
  color: string;
  quantity: number;
  price: number;
  /** Original (purchase) price per pair at the time of sale, for profit reports. */
  cost?: number;
}

export interface OrderTimelineEntry {
  status: OrderStatus;
  date: string;
  note?: string;
}

export interface Order extends BaseEntity {
  number: string;
  customerId: ID;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: Address;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  tax: number;
  shipping: number;
  total: number;
  couponCode?: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  timeline: OrderTimelineEntry[];
  notes?: string;
  /** Where the sale happened. Missing on older data means "online". */
  channel?: SalesChannel;
  /** POS only: who rang up the sale and how it was paid. */
  pos?: PosSaleMeta;
}

export type SalesChannel = "online" | "pos";

export interface PosSaleMeta {
  cashier: string;
  tendered?: number;
  change?: number;
  reference?: string;
  roundOff?: number;
  /** GST % applied to the bill on the POS (after discount). */
  gstRate?: number;
  /** Amount received so far: at the counter plus later collections. Missing means paid in full. */
  paid?: number;
  /** Amount the customer still owes on this sale. Missing or 0 means nothing is pending. */
  balance?: number;
  /** Later payments against the balance, oldest first. */
  collections?: BalanceCollection[];
}

/** A payment collected after the sale, against a pending balance. */
export interface BalanceCollection {
  amount: number;
  method: PaymentMethod;
  reference?: string;
  by: string;
  at: string;
}

/* ---------- Expenses ---------- */

export const EXPENSE_CATEGORIES = [
  "Rent",
  "Salary",
  "Electricity & Utilities",
  "Inventory Purchase",
  "Shipping & Transport",
  "Marketing",
  "Maintenance",
  "Supplies",
  "Food & Refreshments",
  "Other",
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export interface Expense extends BaseEntity {
  title: string;
  category: string;
  amount: number;
  /** Local date YYYY-MM-DD of the expense. */
  date: string;
  paymentMethod: PaymentMethod;
  note?: string;
}

/* ---------- Customers ---------- */

export interface Customer extends BaseEntity {
  name: string;
  email: string;
  phone: string;
  gender: "Male" | "Female" | "Other";
  address: Address;
  status: "active" | "blocked";
  notes?: string;
}

/* ---------- Marketing ---------- */

export type DiscountType = "percentage" | "fixed";

export interface Coupon extends BaseEntity {
  code: string;
  description: string;
  type: DiscountType;
  value: number;
  minPurchase: number;
  maxDiscount?: number | null;
  expiryDate: string;
  usageLimit: number;
  usedCount: number;
  active: boolean;
}

export interface Banner extends BaseEntity {
  title: string;
  subtitle: string;
  description: string;
  buttonLabel: string;
  buttonLink: string;
  desktopImage: string;
  mobileImage: string;
  active: boolean;
  order: number;
}

export type ReviewStatus = "pending" | "approved" | "rejected";

export interface Review extends BaseEntity {
  productId: ID;
  productName: string;
  customerId: ID;
  customerName: string;
  rating: number;
  title: string;
  comment: string;
  status: ReviewStatus;
  verified: boolean;
}

/* ---------- Content ---------- */

export interface PromoBlock {
  id: ID;
  title: string;
  text: string;
  image: string;
  link: string;
  active: boolean;
}

export interface WebsiteContent {
  hero: {
    eyebrow: string;
    title: string;
    subtitle: string;
    ctaLabel: string;
    ctaLink: string;
    secondaryLabel: string;
    secondaryLink: string;
    image: string;
  };
  featuredProductIds: ID[];
  promos: PromoBlock[];
  announcement: {
    enabled: boolean;
    text: string;
    link: string;
    background: string;
  };
  footer: {
    about: string;
    copyright: string;
    newsletterTitle: string;
    newsletterText: string;
  };
  contact: {
    email: string;
    phone: string;
    whatsapp: string;
    address: string;
    hours: string;
  };
  social: {
    instagram: string;
    facebook: string;
    twitter: string;
    youtube: string;
    linkedin: string;
  };
}

/* ---------- Settings ---------- */

export interface StoreSettings {
  store: {
    name: string;
    tagline: string;
    email: string;
    phone: string;
    address: string;
    gstin: string;
    logo: string;
  };
  currency: {
    code: string;
    symbol: string;
    locale: string;
    decimals: number;
    position: "before" | "after";
  };
  tax: {
    enabled: boolean;
    rate: number;
    inclusive: boolean;
    label: string;
  };
  shipping: {
    flatRate: number;
    freeShippingThreshold: number;
    expressRate: number;
    estimatedDays: string;
    codEnabled: boolean;
    codFee: number;
  };
  profile: {
    name: string;
    email: string;
    phone: string;
    role: string;
    avatar: string;
  };
  theme: {
    mode: "dark" | "light";
    accent: string;
    surface: "midnight" | "obsidian" | "slate";
    reduceMotion: boolean;
    compactTables: boolean;
  };
}

/* ---------- System ---------- */

export type ActivityType =
  | "order"
  | "product"
  | "inventory"
  | "customer"
  | "review"
  | "coupon"
  | "content"
  | "settings"
  | "auth";

export interface Activity {
  id: ID;
  type: ActivityType;
  message: string;
  createdAt: string;
}

export interface AppNotification {
  id: ID;
  title: string;
  message: string;
  type: "info" | "success" | "warning" | "danger";
  href?: string;
  read: boolean;
  createdAt: string;
}

export interface AdminUser {
  name: string;
  email: string;
  role: string;
}
