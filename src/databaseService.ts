import { User, Session, Product, Order, PaymentTransaction, NotificationMessage } from "./types";

export class DatabaseService {
  public users = new Map<string, User>();
  public sessions = new Map<string, Session>();
  public products = new Map<string, Product>();
  public orders = new Map<string, Order>();
  public transactions = new Map<string, PaymentTransaction>();
  public notifications = new Map<string, NotificationMessage>();

  private transactionLevel = 0;
  private snapshotState: {
    users: string;
    products: string;
    orders: string;
    transactions: string;
  } | null = null;

  constructor() {
    this.seedDefaultProducts();
  }

  private seedDefaultProducts(): void {
    const defaultProducts: Product[] = [
      { sku: "PROD-001", name: "Wireless Headphones", price: 99.99, weightGrams: 300, stockQuantity: 50, vendorId: "VEND-A" },
      { sku: "PROD-002", name: "Mechanical Keyboard", price: 129.99, weightGrams: 1200, stockQuantity: 20, vendorId: "VEND-B" },
      { sku: "PROD-003", name: "Ergonomic Office Chair", price: 349.99, weightGrams: 15000, stockQuantity: 5, vendorId: "VEND-A" },
      { sku: "PROD-004", name: "USB-C Hub Multiport", price: 45.50, weightGrams: 150, stockQuantity: 100, vendorId: "VEND-C" }
    ];
    for (const p of defaultProducts) {
      this.products.set(p.sku, p);
    }
  }

  public beginTransaction(): void {
    if (this.transactionLevel === 0) {
      this.snapshotState = {
        users: JSON.stringify(Array.from(this.users.entries())),
        products: JSON.stringify(Array.from(this.products.entries())),
        orders: JSON.stringify(Array.from(this.orders.entries())),
        transactions: JSON.stringify(Array.from(this.transactions.entries()))
      };
    }
    this.transactionLevel++;
  }

  public commitTransaction(): void {
    if (this.transactionLevel === 0) {
      throw new Error("No active transaction to commit");
    }
    this.transactionLevel--;
    if (this.transactionLevel === 0) {
      this.snapshotState = null;
    }
  }

  public rollbackTransaction(): void {
    if (this.transactionLevel === 0 || !this.snapshotState) {
      throw new Error("No active transaction to rollback");
    }
    
    // Restore states
    this.users = new Map(JSON.parse(this.snapshotState.users));
    this.products = new Map(JSON.parse(this.snapshotState.products));
    this.orders = new Map(JSON.parse(this.snapshotState.orders));
    this.transactions = new Map(JSON.parse(this.snapshotState.transactions));

    this.transactionLevel = 0;
    this.snapshotState = null;
  }

  public clearAll(): void {
    this.users.clear();
    this.sessions.clear();
    this.products.clear();
    this.orders.clear();
    this.transactions.clear();
    this.notifications.clear();
    this.transactionLevel = 0;
    this.snapshotState = null;
    this.seedDefaultProducts();
  }
}

export const db = new DatabaseService();
