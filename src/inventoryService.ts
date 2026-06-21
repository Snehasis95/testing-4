import { Product } from "./types";
import { db } from "./databaseService";

export class InventoryService {
  public getLowStockItems(threshold = 10): string[] {
    if (threshold < 0) {
      throw new Error("Threshold must be non-negative");
    }

    const lowStock: string[] = [];
    for (const prod of db.products.values()) {
      if (prod.stockQuantity <= threshold) {
        lowStock.push(prod.sku);
      }
    }
    return lowStock.sort();
  }

  public reserveStock(sku: string, quantity: number): boolean {
    if (quantity <= 0) {
      throw new Error("Quantity must be positive");
    }

    const prod = db.products.get(sku);
    if (!prod || prod.stockQuantity < quantity) {
      return false;
    }

    prod.stockQuantity -= quantity;
    db.products.set(sku, prod);
    return true;
  }

  public releaseStock(sku: string, quantity: number): void {
    if (quantity <= 0) {
      throw new Error("Quantity must be positive");
    }

    const prod = db.products.get(sku);
    if (!prod) {
      throw new Error(`Product not found: ${sku}`);
    }

    prod.stockQuantity += quantity;
    db.products.set(sku, prod);
  }

  /**
   * Batch reserve items atomically. Rolls back everything if any item fails stock check.
   */
  public batchReserveStock(reservations: Record<string, number>): { success: boolean; failedSku?: string } {
    db.beginTransaction();
    try {
      for (const [sku, qty] of Object.entries(reservations)) {
        if (qty <= 0) {
          db.rollbackTransaction();
          return { success: false, failedSku: sku };
        }
        const reserved = this.reserveStock(sku, qty);
        if (!reserved) {
          db.rollbackTransaction();
          return { success: false, failedSku: sku };
        }
      }
      db.commitTransaction();
      return { success: true };
    } catch (e) {
      db.rollbackTransaction();
      throw e;
    }
  }

  public calculateInventoryValue(): number {
    let total = 0.0;
    for (const prod of db.products.values()) {
      if (prod.stockQuantity < 0) {
        throw new Error(`Negative stock for ${prod.sku}`);
      }
      if (prod.price < 0) {
        throw new Error(`Negative price for ${prod.sku}`);
      }
      total += prod.stockQuantity * prod.price;
    }
    return Math.round(total * 100) / 100;
  }

  public getExpiringItems(withinDays = 7): string[] {
    if (withinDays < 0) {
      throw new Error("withinDays cannot be negative");
    }

    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() + withinDays);

    const expiring: string[] = [];
    for (const prod of db.products.values()) {
      if (prod.isExpiring && prod.expiryDate) {
        if (prod.expiryDate <= cutoff) {
          expiring.push(prod.sku);
        }
      }
    }
    return expiring.sort();
  }

  public allocateToWarehouses(totalQuantity: number, capacities: Record<string, number>): Record<string, number> {
    if (totalQuantity < 0) {
      throw new Error("totalQuantity cannot be negative");
    }

    const warehouseNames = Object.keys(capacities);
    if (warehouseNames.length === 0) {
      return {};
    }

    const totalCapacity = Object.values(capacities).reduce((a, b) => a + b, 0);
    if (totalCapacity === 0) {
      throw new Error("Total warehouse capacity is zero");
    }

    const allocation: Record<string, number> = {};
    let remaining = totalQuantity;

    for (let i = 0; i < warehouseNames.length; i++) {
      const name = warehouseNames[i];
      const capacity = capacities[name];
      
      if (i === warehouseNames.length - 1) {
        // Last warehouse gets the remaining stock to avoid rounding losses
        allocation[name] = remaining;
      } else {
        const share = Math.floor((totalQuantity * capacity) / totalCapacity);
        allocation[name] = share;
        remaining -= share;
      }
    }

    return allocation;
  }

  public calculateTurnoverRate(unitsSold: number, averageInventory: number, periodDays: number): number {
    if (periodDays < 1) {
      throw new Error("periodDays must be at least 1");
    }
    if (averageInventory <= 0) {
      throw new Error("averageInventory must be positive");
    }
    if (unitsSold < 0) {
      throw new Error("unitsSold cannot be negative");
    }

    const annualizedSales = unitsSold * (365 / periodDays);
    const rate = annualizedSales / averageInventory;
    return Math.round(rate * 100) / 100;
  }
}

export const inventoryService = new InventoryService();
