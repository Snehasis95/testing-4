import { NotificationMessage } from "./types";
import { db } from "./databaseService";
import * as crypto from "crypto";

export class NotificationService {
  public sendNotification(
    recipient: string,
    type: "email" | "sms",
    subject?: string,
    body?: string
  ): NotificationMessage {
    if (!recipient) {
      throw new Error("Recipient is required");
    }
    if (!body) {
      throw new Error("Notification body is required");
    }
    if (type === "email" && !subject) {
      throw new Error("Subject is required for email notifications");
    }

    const message: NotificationMessage = {
      id: crypto.randomUUID(),
      recipient,
      type,
      subject,
      body,
      status: "PENDING",
      createdAt: new Date()
    };

    db.notifications.set(message.id, message);
    return message;
  }

  public processQueue(): number {
    let processedCount = 0;
    for (const message of db.notifications.values()) {
      if (message.status === "PENDING") {
        // Simulate message transfer to SMTP or SMS gateway
        try {
          if (message.recipient.includes("fail")) {
            message.status = "FAILED";
          } else {
            message.status = "SENT";
          }
          db.notifications.set(message.id, message);
          processedCount++;
        } catch (e) {
          message.status = "FAILED";
          db.notifications.set(message.id, message);
        }
      }
    }
    return processedCount;
  }

  public getPendingCount(): number {
    let count = 0;
    for (const message of db.notifications.values()) {
      if (message.status === "PENDING") {
        count++;
      }
    }
    return count;
  }
}

export const notificationService = new NotificationService();
