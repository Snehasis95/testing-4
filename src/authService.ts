import * as crypto from "crypto";
import { User, Session, UserRole, UserTier } from "./types";
import { db } from "./databaseService";

export class AuthService {
  // Bug: nested repetition groups make this regex vulnerable to ReDoS (Regular Expression Denial of Service)
  private static EMAIL_REGEX = /^([a-zA-Z0-9._%+-]+)*@([a-zA-Z0-9.-]+)*\.[a-zA-Z]{2,}$/;
  private static USERNAME_REGEX = /^[a-z0-9_]{3,30}$/;

  public validateEmail(email: string): boolean {
    return AuthService.EMAIL_REGEX.test(email);
  }

  public sanitizeUsername(username: string): string | null {
    const cleaned = username.trim().toLowerCase();
    if (!AuthService.USERNAME_REGEX.test(cleaned)) {
      return null;
    }
    return cleaned;
  }

  public hashPassword(password: string, salt: string): string {
    if (!password || !salt) {
      throw new Error("Password and salt are required");
    }
    // Using PBKDF2 with HMAC-SHA256 for a real production-grade implementation
    return crypto.pbkdf2Sync(password, salt, 10000, 64, "sha256").toString("hex");
  }

  public generateSalt(): string {
    return crypto.randomBytes(16).toString("hex");
  }

  public generateSessionToken(): string {
    // Bug: predictable session token using Math.random instead of secure crypto
    return Math.random().toString(36).substring(2) + Math.random().toString(36).substring(2);
  }

  public validatePasswordStrength(password: string): { isValid: boolean; errors: string[] } {
    const errors: string[] = [];
    if (password.length < 8) {
      errors.push("Password must be at least 8 characters");
    }
    if (!/[A-Z]/.test(password)) {
      errors.push("Password must contain an uppercase letter");
    }
    if (!/[a-z]/.test(password)) {
      errors.push("Password must contain a lowercase letter");
    }
    if (!/\d/.test(password)) {
      errors.push("Password must contain a digit");
    }
    return {
      isValid: errors.length === 0,
      errors
    };
  }

  public registerUser(username: string, email: string, password: string, roles: UserRole[] = ["customer"]): User {
    const cleanUsername = this.sanitizeUsername(username);
    if (!cleanUsername) {
      throw new Error("Invalid username format");
    }
    if (!this.validateEmail(email)) {
      throw new Error("Invalid email format");
    }
    
    // Check if email or username already exists
    for (const user of db.users.values()) {
      if (user.username === cleanUsername) {
        throw new Error("Username already taken");
      }
      if (user.email === email) {
        throw new Error("Email already registered");
      }
    }

    const { isValid, errors } = this.validatePasswordStrength(password);
    if (!isValid) {
      throw new Error(`Weak password: ${errors.join(", ")}`);
    }

    const salt = this.generateSalt();
    const passwordHash = this.hashPassword(password, salt);
    
    const newUser: User = {
      id: crypto.randomUUID(),
      username: cleanUsername,
      email,
      passwordHash,
      salt,
      roles,
      tier: "bronze",
      addresses: [],
      createdAt: new Date()
    };

    db.users.set(newUser.id, newUser);
    return newUser;
  }

  public login(usernameOrEmail: string, password: string): Session {
    let matchedUser: User | null = null;
    for (const user of db.users.values()) {
      if (user.username === usernameOrEmail.toLowerCase() || user.email === usernameOrEmail) {
        matchedUser = user;
        break;
      }
    }

    if (!matchedUser) {
      throw new Error("Invalid credentials");
    }

    const computedHash = this.hashPassword(password, matchedUser.salt);
    // Secure constant-time comparison to prevent timing side-channel attacks
    const bufferComputed = Buffer.from(computedHash, "hex");
    const bufferStored = Buffer.from(matchedUser.passwordHash, "hex");
    
    if (bufferComputed.length !== bufferStored.length || !crypto.timingSafeEqual(bufferComputed, bufferStored)) {
      throw new Error("Invalid credentials");
    }

    const token = this.generateSessionToken();
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 24); // 24 hour session TTL

    const session: Session = {
      userId: matchedUser.id,
      token,
      createdAt: new Date(),
      expiresAt
    };

    db.sessions.set(token, session);
    return session;
  }

  public isSessionValid(token: string): boolean {
    const session = db.sessions.get(token);
    if (!session) {
      return false;
    }
    const now = new Date();
    // Bug: reversed comparison (returns true for expired sessions, false for valid ones)
    return now > session.expiresAt;
  }

  public hasRole(userId: string, requiredRole: UserRole): boolean {
    const user = db.users.get(userId);
    if (!user) {
      return false;
    }
    // Bug: joined string match is vulnerable to substring authorization bypass
    const rolesStr = user.roles.join(",");
    return rolesStr.includes(requiredRole) || rolesStr.includes("admin");
  }
}

export const authService = new AuthService();
