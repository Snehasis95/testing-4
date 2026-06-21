import { CartItem, Address, Coupon, Order, OrderStatus, OrderItem } from "./types";
import { db } from "./databaseService";
import { cartService } from "./cartService";
import { inventoryService } from "./inventoryService";
import { pricingEngine } from "./pricingEngine";
import { shippingService } from "./shippingService";
import { notificationService } from "./notificationService";
import * as crypto from "crypto";

export class OrderService {
  public calculateTax(subtotal: number, destination: Address): number {
    if (subtotal < 0) {
      throw new Error("Subtotal cannot be negative");
    }

    if (destination.country.toLowerCase() !== "us" && destination.country.toLowerCase() !== "usa") {
      return 0.0; // No US sales tax on international orders
    }

    let rate = 0.05; // Base US rate
    const state = destination.state.toUpperCase();
    if (state === "CA") {
      rate = 0.0825; // California
    } else if (state === "NY") {
      rate = 0.08875; // New York
    } else if (state === "TX") {
      rate = 0.0625; // Texas
    }

    return Math.round(subtotal * rate * 100) / 100;
  }

  public async checkout(
    userId: string,
    cart: CartItem[],
    shippingAddress: Address,
    shippingMethod: "Standard" | "Express",
    couponCode?: string
  ): Promise<Order> {
    if (cart.length === 0) {
      throw new Error("Cart is empty");
    }

    const user = db.users.get(userId);
    if (!user) {
      throw new Error("User not found");
    }

    try {
      // 1. Check and reserve stock atomically
      const reservations: Record<string, number> = {};
      for (const item of cart) {
        reservations[item.sku] = item.quantity;
      }

      const { success, failedSku } = inventoryService.batchReserveStock(reservations);
      if (!success) {
        throw new Error(`Insufficient stock for item: ${failedSku}`);
      }

      // Begin atomic database transaction for inventory check and reservation
      db.beginTransaction();

      // 2. Pricing and Discount Calculations
      let subtotal = cartService.getCartTotal(cart);
      
      // Apply bulk discounts to item pricing first
      const orderItems: OrderItem[] = [];
      let discountedSubtotal = 0;

      for (const item of cart) {
        const prod = db.products.get(item.sku);
        if (!prod) {
          throw new Error(`Product metadata missing: ${item.sku}`);
        }
        
        const pricePerUnit = pricingEngine.calculateBulkDiscount(item.price, item.quantity);
        discountedSubtotal += pricePerUnit * item.quantity;

        orderItems.push({
          sku: item.sku,
          name: prod.name,
          price: pricePerUnit,
          quantity: item.quantity,
          vendorId: item.vendorId
        });
      }

      // 3. User tier base discounts
      const tierRate = pricingEngine.getTierDiscount(user.tier);
      const tierDiscount = discountedSubtotal * tierRate;
      let runningTotal = discountedSubtotal - tierDiscount;

      // 4. Coupon Application
      let couponDiscount = 0;
      if (couponCode) {
        let coupon: Coupon | undefined;
        // Mock query for coupon
        if (couponCode === "SAVE10") {
          coupon = { code: "SAVE10", type: "percent", value: 10, minOrder: 50 };
        } else if (couponCode === "FIXED20") {
          coupon = { code: "FIXED20", type: "fixed", value: 20, minOrder: 100 };
        }

        if (coupon) {
          const validation = pricingEngine.validateCoupon(coupon, runningTotal, user.tier);
          if (validation.isValid) {
            const preCoupon = runningTotal;
            runningTotal = pricingEngine.applyCoupon(runningTotal, coupon);
            couponDiscount = preCoupon - runningTotal;
          }
        }
      }

      const totalDiscount = tierDiscount + couponDiscount;

      // 5. Shipping Cost
      const totalWeight = shippingService.calculateCartWeight(
        cart.map(c => ({
          weightGrams: db.products.get(c.sku)?.weightGrams || 100,
          quantity: c.quantity
        }))
      );
      
      const shippingRates = shippingService.calculateShippingRates(runningTotal, totalWeight, shippingAddress);
      const selectedRate = shippingRates.find(r => r.method === shippingMethod);
      if (!selectedRate) {
        throw new Error(`Shipping method ${shippingMethod} not available`);
      }

      // 6. Tax
      const tax = this.calculateTax(runningTotal, shippingAddress);

      // 7. Total sum
      const orderTotal = Math.round((runningTotal + selectedRate.cost + tax) * 100) / 100;

      // Create Order
      const newOrder: Order = {
        id: crypto.randomUUID(),
        userId,
        items: orderItems,
        subtotal,
        discount: Math.round(totalDiscount * 100) / 100,
        tax,
        shippingCost: selectedRate.cost,
        total: orderTotal,
        shippingAddress,
        status: "PENDING",
        createdAt: new Date(),
        updatedAt: new Date()
      };

      db.orders.set(newOrder.id, newOrder);
      
      // Commit the transaction - reservation and order persist successfully!
      db.commitTransaction();

      // Trigger asynchronous invoice notification
      notificationService.sendNotification(
        user.email,
        "email",
        "Order Confirmed",
        `Hi ${user.username}, your order #${newOrder.id} has been placed. Total: $${newOrder.total}.`
      );

      return newOrder;
    } catch (e) {
      // Rollback transaction to release reserved stock on checkout failure
      db.rollbackTransaction();
      throw e;
    }
  }

  public updateOrderStatus(orderId: string, status: OrderStatus): Order {
    const order = db.orders.get(orderId);
    if (!order) {
      throw new Error("Order not found");
    }

    // State machine constraints
    if (order.status === "DELIVERED" || order.status === "CANCELLED" || order.status === "REFUNDED") {
      throw new Error(`Cannot transition order from final state: ${order.status}`);
    }

    order.status = status;
    order.updatedAt = new Date();
    db.orders.set(orderId, order);
    return order;
  }

  public refundOrder(orderId: string): Order {
    const order = db.orders.get(orderId);
    if (!order) {
      throw new Error("Order not found");
    }

    if (order.status !== "PAID" && order.status !== "SHIPPED") {
      throw new Error("Order must be PAID or SHIPPED to be eligible for a refund");
    }

    // Process refund - release stock back to inventory
    for (const item of order.items) {
      inventoryService.releaseStock(item.sku, item.quantity);
    }

    order.status = "REFUNDED";
    order.updatedAt = new Date();
    db.orders.set(orderId, order);
    return order;
  }
}

export const orderService = new OrderService();
