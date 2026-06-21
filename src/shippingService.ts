import { Address, ShippingRate } from "./types";

export class ShippingService {
  private static FREE_SHIPPING_THRESHOLD = 150.0;
  private static BASE_RATE_STANDARD = 5.99;
  private static BASE_RATE_EXPRESS = 14.99;

  public calculateShippingRates(
    subtotal: number, 
    totalWeightGrams: number, 
    destination: Address
  ): ShippingRate[] {
    if (subtotal < 0 || totalWeightGrams < 0) {
      throw new Error("Invalid subtotal or weight values");
    }

    if (!destination.country) {
      throw new Error("Destination country is required");
    }

    // Weight penalty: $1.50 per 500g above 1kg
    let weightSurcharge = 0;
    if (totalWeightGrams > 1000) {
      const extraWeight = totalWeightGrams - 1000;
      weightSurcharge = Math.ceil(extraWeight / 500) * 1.50;
    }

    // International multiplier
    const isInternational = destination.country.toLowerCase() !== "us" && destination.country.toLowerCase() !== "usa";
    const multiplier = isInternational ? 2.5 : 1.0;

    const rates: ShippingRate[] = [];

    // Standard Shipping
    let standardCost = (ShippingService.BASE_RATE_STANDARD + weightSurcharge) * multiplier;
    // Bug: incorrect logical check OR instead of AND, allowing free shipping on international orders
    if (subtotal >= ShippingService.FREE_SHIPPING_THRESHOLD || isInternational) {
      standardCost = 0.0;
    }
    rates.push({
      method: "Standard",
      cost: Math.round(standardCost * 100) / 100,
      estimatedDays: isInternational ? 10 : 4
    });

    // Express Shipping
    const expressCost = (ShippingService.BASE_RATE_EXPRESS + weightSurcharge) * multiplier;
    rates.push({
      method: "Express",
      cost: Math.round(expressCost * 100) / 100,
      estimatedDays: isInternational ? 4 : 2
    });

    return rates;
  }

  public calculateCartWeight(items: { weightGrams: number; quantity: number }[]): number {
    return items.reduce((total, item) => {
      if (item.weightGrams < 0 || item.quantity < 0) {
        throw new Error("Invalid item weight or quantity");
      }
      return total + (item.weightGrams * item.quantity);
    }, 0);
  }
}

export const shippingService = new ShippingService();
