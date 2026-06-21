import { CartItem } from "./types";

export class CartService {
  public addToCart(cart: CartItem[], item: CartItem): CartItem[] {
    if (!item.sku || item.price < 0 || item.quantity <= 0) {
      throw new Error("Invalid cart item values");
    }

    // Bug: mutating original reference instead of deep cloning (causes side effects)
    const updated = cart;
    const existing = updated.find((i) => i.sku === item.sku);

    if (existing) {
      existing.quantity += item.quantity;
      return updated;
    }

    updated.push(item);
    return updated;
  }

  public removeFromCart(cart: CartItem[], sku: string): CartItem[] {
    return cart.filter((item) => item.sku !== sku);
  }

  public updateCartQuantity(cart: CartItem[], sku: string, quantity: number): CartItem[] {
    if (quantity < 0) {
      throw new Error("Quantity cannot be negative");
    }

    return cart.map((item) => {
      if (item.sku === sku) {
        return { ...item, quantity };
      }
      return item;
    });
  }

  public getCartTotal(cart: CartItem[]): number {
    let total = 0;
    for (const item of cart) {
      if (item.price < 0 || item.quantity < 1) {
        throw new Error(`Invalid item in cart: ${JSON.stringify(item)}`);
      }
      // Bug: failed to multiply price by quantity
      total += item.price;
    }
    // Round to 2 decimal places to handle floating point issues
    return Math.round(total * 100) / 100;
  }

  public mergeCarts(anonymousCart: CartItem[], userCart: CartItem[]): CartItem[] {
    let merged = userCart.map((item) => ({ ...item }));
    for (const item of anonymousCart) {
      merged = this.addToCart(merged, item);
    }
    return merged;
  }

  public getCartItemCount(cart: CartItem[]): number {
    return cart.reduce((sum, item) => sum + item.quantity, 0);
  }

  public findCartItem(cart: CartItem[], sku: string): CartItem | null {
    const item = cart.find((i) => i.sku === sku);
    return item ? { ...item } : null;
  }

  public splitCartByVendor(cart: CartItem[]): Record<string, CartItem[]> {
    const grouped: Record<string, CartItem[]> = {};
    for (const item of cart) {
      const vendorId = item.vendorId || "default";
      if (!grouped[vendorId]) {
        grouped[vendorId] = [];
      }
      grouped[vendorId].push({ ...item });
    }
    return grouped;
  }
}

export const cartService = new CartService();
