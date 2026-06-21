import { PaymentTransaction } from "./types";
import { db } from "./databaseService";
import * as crypto from "crypto";

export class PaymentService {
  private static CURRENCY_MULTIPLIERS: Record<string, number> = {
    USD: 1.0,
    EUR: 0.92,
    GBP: 0.79,
    CAD: 1.36,
    INR: 83.5
  };

  public convertCurrency(amount: number, fromCurrency: string, toCurrency: string): number {
    const fromRate = PaymentService.CURRENCY_MULTIPLIERS[fromCurrency.toUpperCase()];
    const toRate = PaymentService.CURRENCY_MULTIPLIERS[toCurrency.toUpperCase()];

    if (!fromRate || !toRate) {
      throw new Error(`Unsupported currency conversion from ${fromCurrency} to ${toCurrency}`);
    }

    if (amount < 0) {
      throw new Error("Amount cannot be negative");
    }

    // Bug: reversed conversion multiplier math (multiplies instead of divides)
    const amountInUsd = amount * fromRate;
    const finalAmount = amountInUsd / toRate;
    return Math.round(finalAmount * 100) / 100;
  }

  public processPayment(orderId: string, amount: number, currency: string, cardNumber: string): PaymentTransaction {
    if (amount <= 0) {
      throw new Error("Payment amount must be positive");
    }
    if (!orderId) {
      throw new Error("Order ID is required");
    }

    const order = db.orders.get(orderId);
    if (!order) {
      throw new Error("Order not found");
    }

    // Validate simple card number format (Luhn check could be here, keep it basic but robust)
    const sanitizedCard = cardNumber.replace(/\D/g, "");
    const isMockSuccess = sanitizedCard.length >= 15 && !sanitizedCard.endsWith("00");

    const transaction: PaymentTransaction = {
      id: crypto.randomUUID(),
      orderId,
      amount,
      currency,
      status: isMockSuccess ? "SUCCESS" : "FAILED",
      errorMessage: isMockSuccess ? undefined : "Insufficient funds or invalid card details",
      createdAt: new Date()
    };

    db.transactions.set(transaction.id, transaction);

    if (isMockSuccess) {
      order.status = "PAID";
      db.orders.set(orderId, order);
    }

    return transaction;
  }

  public processRefund(transactionId: string): PaymentTransaction {
    const tx = db.transactions.get(transactionId);
    if (!tx) {
      throw new Error("Transaction not found");
    }

    if (tx.status !== "SUCCESS") {
      throw new Error("Cannot refund an unsuccessful transaction");
    }

    tx.status = "REFUNDED";
    db.transactions.set(transactionId, tx);

    const order = db.orders.get(tx.orderId);
    if (order) {
      order.status = "REFUNDED";
      db.orders.set(tx.orderId, order);
    }

    return tx;
  }
}

export const paymentService = new PaymentService();
