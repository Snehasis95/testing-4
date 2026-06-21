import { Product, Order, User } from "./types";
import { db } from "./databaseService";

export class DbQueries {
  public findProductsByCategory(category: string): Product[] {
    // Basic filter simulation
    const results: Product[] = [];
    for (const prod of db.products.values()) {
      if (prod.name.toLowerCase().includes(category.toLowerCase())) {
        results.push({ ...prod });
      }
    }
    return results;
  }

  public findOrdersByUserId(userId: string): Order[] {
    const results: Order[] = [];
    for (const order of db.orders.values()) {
      if (order.userId === userId) {
        results.push({ ...order });
      }
    }
    // Sort descending by creation date
    return results.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  public searchProducts(query: string, minPrice = 0, maxPrice = Infinity): Product[] {
    if (minPrice < 0 || maxPrice < minPrice) {
      throw new Error("Invalid price filter range");
    }

    const results: Product[] = [];
    const searchTerms = query.toLowerCase().split(/\s+/);

    for (const prod of db.products.values()) {
      const matchName = searchTerms.every(term => prod.name.toLowerCase().includes(term));
      const matchSku = prod.sku.toLowerCase() === query.toLowerCase().trim();
      const matchPrice = prod.price >= minPrice && prod.price <= maxPrice;

      if ((matchName || matchSku) && matchPrice) {
        results.push({ ...prod });
      }
    }

    return results;
  }

  public getVendorInventory(vendorId: string): Product[] {
    const results: Product[] = [];
    for (const prod of db.products.values()) {
      if (prod.vendorId === vendorId) {
        results.push({ ...prod });
      }
    }
    return results;
  }
}

export const dbQueries = new DbQueries();
