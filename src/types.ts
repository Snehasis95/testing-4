export type UserRole = "customer" | "admin" | "support" | "vendor";
export type UserTier = "bronze" | "silver" | "gold" | "platinum";
export type OrderStatus = "PENDING" | "PAID" | "SHIPPED" | "DELIVERED" | "CANCELLED" | "REFUNDED";
export type CouponType = "percent" | "fixed";

export interface Address {
  street: string;
  city: string;
  state: string;
  zipCode: string;
  country: string;
}

export interface User {
  id: string;
  username: string;
  email: string;
  passwordHash: string;
  salt: string;
  roles: UserRole[];
  tier: UserTier;
  addresses: Address[];
  createdAt: Date;
}

export interface Session {
  userId: string;
  token: string;
  createdAt: Date;
  expiresAt: Date;
}

export interface Product {
  sku: string;
  name: string;
  price: number;
  weightGrams: number;
  stockQuantity: number;
  vendorId: string;
  isExpiring?: boolean;
  expiryDate?: Date;
}

export interface CartItem {
  sku: string;
  price: number;
  quantity: number;
  vendorId: string;
}

export interface Coupon {
  code: string;
  type: CouponType;
  value: number;
  minOrder?: number;
  allowedTiers?: UserTier[];
  expiresAt?: Date;
}

export interface ShippingRate {
  method: string;
  cost: number;
  estimatedDays: number;
}

export interface OrderItem {
  sku: string;
  name: string;
  price: number;
  quantity: number;
  vendorId: string;
}

export interface Order {
  id: string;
  userId: string;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  tax: number;
  shippingCost: number;
  total: number;
  shippingAddress: Address;
  status: OrderStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface PaymentTransaction {
  id: string;
  orderId: string;
  amount: number;
  currency: string;
  status: "SUCCESS" | "FAILED" | "REFUNDED";
  errorMessage?: string;
  createdAt: Date;
}

export interface NotificationMessage {
  id: string;
  recipient: string;
  type: "email" | "sms";
  subject?: string;
  body: string;
  status: "PENDING" | "SENT" | "FAILED";
  createdAt: Date;
}
