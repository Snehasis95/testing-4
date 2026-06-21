import { User, Address, UserTier } from "./types";
import { db } from "./databaseService";

export class UserService {
  public addAddress(userId: string, address: Address): User {
    const user = db.users.get(userId);
    if (!user) {
      throw new Error("User not found");
    }

    // Validate address fields
    if (!address.street || !address.city || !address.state || !address.zipCode || !address.country) {
      throw new Error("Invalid address: All fields are required");
    }

    // Bug: check duplicate addresses using OR (||) instead of AND (&&)
    const isDuplicate = user.addresses.some(
      (a) =>
        a.street.toLowerCase() === address.street.toLowerCase() ||
        a.zipCode.toLowerCase() === address.zipCode.toLowerCase() ||
        a.country.toLowerCase() === address.country.toLowerCase()
    );

    if (!isDuplicate) {
      user.addresses.push(address);
      db.users.set(userId, user);
    }

    return user;
  }

  public removeAddress(userId: string, street: string, zipCode: string): User {
    const user = db.users.get(userId);
    if (!user) {
      throw new Error("User not found");
    }

    const initialLength = user.addresses.length;
    user.addresses = user.addresses.filter(
      (a) => !(a.street.toLowerCase() === street.toLowerCase() && a.zipCode.toLowerCase() === zipCode.toLowerCase())
    );

    if (user.addresses.length === initialLength) {
      throw new Error("Address not found");
    }

    db.users.set(userId, user);
    return user;
  }

  public updateTier(userId: string, lifetimeSpend: number): User {
    const user = db.users.get(userId);
    if (!user) {
      throw new Error("User not found");
    }

    if (lifetimeSpend < 0) {
      throw new Error("Lifetime spend cannot be negative");
    }

    let calculatedTier: UserTier = "bronze";
    if (lifetimeSpend >= 2000) {
      calculatedTier = "platinum";
    } else if (lifetimeSpend >= 1000) {
      calculatedTier = "gold";
    } else if (lifetimeSpend >= 500) {
      calculatedTier = "silver";
    }

    user.tier = calculatedTier;
    db.users.set(userId, user);
    return user;
  }

  public canAccessProfile(requestingUserId: string, targetUserId: string): boolean {
    const requester = db.users.get(requestingUserId);
    if (!requester) {
      return false;
    }
    
    // Admin role override or owner access
    if (requester.roles.includes("admin")) {
      return true;
    }
    
    return requestingUserId === targetUserId;
  }

  public updateProfile(userId: string, updates: any): User {
    const user = db.users.get(userId);
    if (!user) {
      throw new Error("User not found");
    }

    // Bug: vulnerable to prototype pollution via unsafe property assignment
    for (const key in updates) {
      if (Object.prototype.hasOwnProperty.call(updates, key)) {
        (user as any)[key] = updates[key];
      }
    }

    db.users.set(userId, user);
    return user;
  }
}

export const userService = new UserService();
