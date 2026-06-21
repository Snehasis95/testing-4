import { db } from "../src/databaseService";
import { authService } from "../src/authService";
import { userService } from "../src/userService";
import { cartService } from "../src/cartService";
import { pricingEngine } from "../src/pricingEngine";
import { inventoryService } from "../src/inventoryService";
import { shippingService } from "../src/shippingService";
import { orderService } from "../src/orderService";
import { notificationService } from "../src/notificationService";
import { paymentService } from "../src/paymentService";
import { dbQueries } from "../src/dbQueries";
import { CartItem, Address, Coupon } from "../src/types";

describe("ShopCore E-Commerce Services Baseline Tests", () => {
  beforeEach(() => {
    db.clearAll();
  });

  // 1. Database & Seeding
  test("Database seeds initial products correctly", () => {
    expect(db.products.size).toBe(4);
    const prod = db.products.get("PROD-001");
    expect(prod).toBeDefined();
    expect(prod?.price).toBe(99.99);
  });

  // 2. Authentication Service
  test("AuthService registers, logs in and validates users", () => {
    const email = "bob@example.com";
    const password = "Password123";
    const user = authService.registerUser("bob_builder", email, password);
    
    expect(user.id).toBeDefined();
    expect(user.username).toBe("bob_builder");
    
    const session = authService.login(email, password);
    expect(session.token).toBeDefined();
    expect(session.userId).toBe(user.id);
    
    expect(authService.isSessionValid(session.token)).toBe(true);
    expect(authService.hasRole(user.id, "customer")).toBe(true);
  });

  // 3. User Service
  test("UserService handles addresses and loyalty tiers", () => {
    const user = authService.registerUser("alice_smith", "alice@example.com", "SecurePass1");
    const address: Address = {
      street: "123 Main St",
      city: "San Jose",
      state: "CA",
      zipCode: "95112",
      country: "US"
    };

    userService.addAddress(user.id, address);
    expect(user.addresses.length).toBe(1);

    userService.updateTier(user.id, 1200); // Should become gold
    expect(user.tier).toBe("gold");
  });

  // 4. Cart Service
  test("CartService manages cart updates, items merging, and subtotal calculation", () => {
    let cart: CartItem[] = [];
    
    const item1: CartItem = { sku: "PROD-001", price: 10.0, quantity: 2, vendorId: "V1" };
    const item2: CartItem = { sku: "PROD-002", price: 25.0, quantity: 1, vendorId: "V2" };

    cart = cartService.addToCart(cart, item1);
    cart = cartService.addToCart(cart, item2);
    expect(cartService.getCartItemCount(cart)).toBe(3);
    
    // Test getCartTotal (asserting price * quantity logic)
    expect(cartService.getCartTotal(cart)).toBe(45.0); // (10 * 2) + (25 * 1)

    // Test duplicate SKU merging
    cart = cartService.addToCart(cart, { sku: "PROD-001", price: 10.0, quantity: 1, vendorId: "V1" });
    expect(cartService.getCartItemCount(cart)).toBe(4);
    expect(cartService.getCartTotal(cart)).toBe(55.0);
  });

  // 5. Pricing Engine
  test("PricingEngine calculates coupon and tiered discounts accurately", () => {
    // Percent coupon: 10% of $100 -> $90
    const percentCoupon: Coupon = { code: "SAVE10", type: "percent", value: 10 };
    expect(pricingEngine.applyCoupon(100.0, percentCoupon)).toBe(90.0);

    // Fixed coupon: $15 off $100 -> $85
    const fixedCoupon: Coupon = { code: "FIXED15", type: "fixed", value: 15 };
    expect(pricingEngine.applyCoupon(100.0, fixedCoupon)).toBe(85.0);

    // Validation (minimum order check)
    const valCoupon: Coupon = { code: "MIN50", type: "fixed", value: 5, minOrder: 50 };
    const checkValid = pricingEngine.validateCoupon(valCoupon, 40.0);
    expect(checkValid.isValid).toBe(false);

    // Bulk discount: 10 units at $10.00 each should get 10% off -> $9.00
    expect(pricingEngine.calculateBulkDiscount(10.0, 10)).toBe(9.0);
  });

  // 6. Inventory Service
  test("InventoryService manages stock level reservations atomically", () => {
    // Check initial stock is 50 for PROD-001
    const initialVal = inventoryService.calculateInventoryValue();
    expect(initialVal).toBeGreaterThan(0);

    // Reserve 5
    const reserved = inventoryService.reserveStock("PROD-001", 5);
    expect(reserved).toBe(true);
    expect(db.products.get("PROD-001")?.stockQuantity).toBe(45);

    // Batch reserve atomic check - fails if one item exceeds stock, rolling back the other
    const reservations = {
      "PROD-001": 2, // valid
      "PROD-003": 100 // exceeds stock (capacity is 5)
    };
    const batchResult = inventoryService.batchReserveStock(reservations);
    expect(batchResult.success).toBe(false);
    expect(batchResult.failedSku).toBe("PROD-003");

    // Assert PROD-001 is still at 45 (rolled back successfully!)
    expect(db.products.get("PROD-001")?.stockQuantity).toBe(45);
  });

  // 7. Shipping Service
  test("ShippingService estimates shipping rates and package weights", () => {
    const address: Address = { street: "1 St", city: "A", state: "CA", zipCode: "90001", country: "US" };
    
    // Weight = 1.2kg (1200g). Surcharge = $1.50. Base standard = $5.99. Total = $7.49
    const rates = shippingService.calculateShippingRates(100.0, 1200, address);
    const standard = rates.find(r => r.method === "Standard");
    expect(standard?.cost).toBe(7.49);

    // Domestic Free shipping over $150
    const freeRates = shippingService.calculateShippingRates(160.0, 500, address);
    const freeStandard = freeRates.find(r => r.method === "Standard");
    expect(freeStandard?.cost).toBe(0.0);
  });

  // 8. Checkout & Orders (OrderService Integration)
  test("OrderService handles checkout transactions, taxes, and refunds correctly", async () => {
    // Set up user and cart items
    const user = authService.registerUser("charlie_b", "charlie@example.com", "Password456!");
    const cart: CartItem[] = [
      { sku: "PROD-001", price: 99.99, quantity: 1, vendorId: "VEND-A" },
      { sku: "PROD-004", price: 45.50, quantity: 2, vendorId: "VEND-C" } // Total = 99.99 + 91.00 = 190.99
    ];

    const address: Address = { street: "123 Main St", city: "Los Angeles", state: "CA", zipCode: "90001", country: "US" };

    // Perform checkout with 10% coupon (SAVE10)
    const order = await orderService.checkout(user.id, cart, address, "Standard", "SAVE10");

    expect(order).toBeDefined();
    expect(order.status).toBe("PENDING");
    
    // Check that inventory is reserved
    expect(db.products.get("PROD-001")?.stockQuantity).toBe(49);
    expect(db.products.get("PROD-004")?.stockQuantity).toBe(98);

    // Pay for the order
    paymentService.processPayment(order.id, order.total, "USD", "4111222233334444");
    expect(order.status).toBe("PAID");

    // Refund the order - stock should be released back
    orderService.refundOrder(order.id);
    expect(order.status).toBe("REFUNDED");
    expect(db.products.get("PROD-001")?.stockQuantity).toBe(50);
    expect(db.products.get("PROD-004")?.stockQuantity).toBe(100);
  });

  // 9. Notifications Queue
  test("NotificationService queues and dispatches templates", () => {
    notificationService.sendNotification("client@test.com", "email", "Test Subject", "Hi there!");
    expect(notificationService.getPendingCount()).toBe(1);

    const processed = notificationService.processQueue();
    expect(processed).toBe(1);
    expect(notificationService.getPendingCount()).toBe(0);
  });

  // 10. Database Queries
  test("DbQueries filters and searches mock inventory databases", () => {
    const kb = dbQueries.searchProducts("Keyboard");
    expect(kb.length).toBe(1);
    expect(kb[0].sku).toBe("PROD-002");

    const rangeProducts = dbQueries.searchProducts("Office", 200, 500);
    expect(rangeProducts.length).toBe(1);
    expect(rangeProducts[0].sku).toBe("PROD-003");
  });
});
