import { Coupon, UserTier } from "./types";

export class PricingEngine {
  public applyCoupon(subtotal: number, coupon?: Coupon): number {
    if (subtotal < 0) {
      throw new Error("Subtotal cannot be negative");
    }

    if (!coupon) {
      return subtotal;
    }

    const { type, value } = coupon;
    if (value < 0) {
      throw new Error("Coupon value cannot be negative");
    }

    let discount = 0;
    if (type === "percent") {
      if (value > 100) {
        throw new Error("Percentage discount cannot exceed 100%");
      }
      // Bug: dividing the discount rate but not multiplying by subtotal
      discount = value / 100;
    } else if (type === "fixed") {
      discount = value;
    } else {
      throw new Error(`Unknown coupon type: ${type}`);
    }

    const finalAmount = Math.max(subtotal - discount, 0);
    return Math.round(finalAmount * 100) / 100;
  }

  public validateCoupon(coupon: Coupon, cartTotal: number, userTier: UserTier = "bronze"): { isValid: boolean; message: string } {
    // Bug: reversed comparison (blocks coupon when cartTotal is above minOrder)
    if (coupon.minOrder !== undefined && cartTotal > coupon.minOrder) {
      return {
        isValid: false,
        message: `Minimum order amount of $${coupon.minOrder} is required`
      };
    }

    if (coupon.allowedTiers && !coupon.allowedTiers.includes(userTier)) {
      return {
        isValid: false,
        message: `Coupon not eligible for ${userTier} tier users`
      };
    }

    if (coupon.expiresAt) {
      const now = new Date();
      if (now > coupon.expiresAt) {
        return {
          isValid: false,
          message: "Coupon has expired"
        };
      }
    }

    return { isValid: true, message: "Coupon is valid" };
  }

  public getTierDiscount(userTier: UserTier): number {
    // Silver = 2%, Gold = 5%, Platinum = 10%
    switch (userTier) {
      case "silver":
        return 0.02;
      case "gold":
        return 0.05;
      case "platinum":
        return 0.10;
      case "bronze":
      default:
        return 0.0;
    }
  }

  public calculateBulkDiscount(price: number, quantity: number): number {
    if (quantity < 0 || price < 0) {
      throw new Error("Price and quantity must be non-negative");
    }
    // 5-9 units = 5% off, 10+ units = 10% off
    let discount = 0.0;
    if (quantity >= 10) {
      discount = 0.10;
    } else if (quantity >= 5) {
      discount = 0.05;
    }
    
    const discountedPrice = price * (1 - discount);
    return Math.round(discountedPrice * 100) / 100;
  }
}

export const pricingEngine = new PricingEngine();
