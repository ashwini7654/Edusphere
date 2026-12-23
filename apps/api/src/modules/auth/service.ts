import crypto from "node:crypto";
import type { AppConfig } from "../../config/env";
import { conflict, forbidden, notFound, unauthorized } from "../../lib/errors";
import { hashPassword, verifyPassword } from "../../lib/password";
import { toPublicUser, type InMemoryStore } from "../../lib/store";
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "../../lib/tokens";
import type { PublicUser, Role, UserRecord } from "../../types/domain";

const ALLOWED_SELF_SIGNUP_ROLES: Role[] = [
  "learner",
  "instructor",
  "course_author",
  "assessor",
];

export interface AuthTokenBundle {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export class AuthService {
  constructor(
    private readonly store: InMemoryStore,
    private readonly config: AppConfig,
  ) {}

  signup(input: {
    email: string;
    password: string;
    displayName: string;
    role?: string;
  }): AuthTokenBundle {
    if (input.role === "admin") {
      throw forbidden(
        "PRIVILEGE_ESCALATION_BLOCKED",
        "Administrator accounts are provisioned internally and cannot be self-assigned",
      );
    }

    const assignedRole: Role =
      input.role && ALLOWED_SELF_SIGNUP_ROLES.includes(input.role as Role)
        ? (input.role as Role)
        : "learner";

    const email = input.email.toLowerCase();
    if (this.store.usersByEmail.has(email)) {
      throw conflict("EMAIL_ALREADY_EXISTS", "An account with this email already exists");
    }

    const now = new Date().toISOString();
    const user: UserRecord = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      email,
      passwordHash: hashPassword(input.password),
      displayName: input.displayName,
      role: assignedRole,
      bio: "",
      timezone: "UTC",
      notificationPrefs: {
        deadlines: true,
        grades: true,
        certificates: true,
        announcements: false,
      },
      createdAt: now,
      updatedAt: now,
    };

    this.store.users.set(user.id, user);
    this.store.usersByEmail.set(email, user.id);

    this.store.notifications.unshift({
      id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
      userId: user.id,
      type: "system",
      title: "Welcome to EduSphere",
      message: "Explore the course catalog to enroll in your first track.",
      link: "/courses",
      read: false,
      createdAt: now,
    });

    return this.issueTokens(user);
  }

  login(input: { email: string; password: string }): AuthTokenBundle {
    const email = input.email.toLowerCase();
    const userId = this.store.usersByEmail.get(email);
    const user = userId ? this.store.users.get(userId) : undefined;

    if (!user || !verifyPassword(input.password, user.passwordHash)) {
      throw unauthorized("INVALID_CREDENTIALS", "Invalid email or password");
    }

    return this.issueTokens(user);
  }

  refresh(refreshToken: string | undefined): AuthTokenBundle {
    if (!refreshToken) {
      throw unauthorized("REFRESH_TOKEN_REQUIRED", "Refresh token is required");
    }

    let payload;
    try {
      payload = verifyRefreshToken(refreshToken, this.config);
    } catch {
      throw unauthorized("INVALID_REFRESH_TOKEN", "Refresh token is invalid or expired");
    }

    const record = this.store.refreshTokens.get(payload.jti);
    if (!record || record.revoked || record.expiresAt < Date.now()) {
      throw unauthorized("REFRESH_TOKEN_REVOKED", "Refresh token has been revoked or expired");
    }

    const user = this.store.users.get(payload.sub);
    if (!user) {
      throw unauthorized("INVALID_REFRESH_TOKEN", "Account no longer exists");
    }

    // Rotate refresh token: revoke the old jti immediately.
    record.revoked = true;
    return this.issueTokens(user);
  }

  logout(refreshToken: string | undefined): void {
    if (!refreshToken) return;
    try {
      const payload = verifyRefreshToken(refreshToken, this.config);
      const record = this.store.refreshTokens.get(payload.jti);
      if (record) {
        record.revoked = true;
      }
    } catch {
      // Logout is idempotent even when token is expired or malformed.
    }
  }

  getMe(userId: string): PublicUser {
    const user = this.store.users.get(userId);
    if (!user) {
      throw notFound("USER_NOT_FOUND", "User profile not found");
    }
    return toPublicUser(user);
  }

  updateMe(
    userId: string,
    patch: {
      displayName?: string;
      bio?: string;
      timezone?: string;
      notificationPrefs?: Partial<UserRecord["notificationPrefs"]>;
    },
  ): PublicUser {
    const user = this.store.users.get(userId);
    if (!user) {
      throw notFound("USER_NOT_FOUND", "User profile not found");
    }

    if (patch.displayName !== undefined) user.displayName = patch.displayName;
    if (patch.bio !== undefined) user.bio = patch.bio;
    if (patch.timezone !== undefined) user.timezone = patch.timezone;
    if (patch.notificationPrefs) {
      user.notificationPrefs = {
        ...user.notificationPrefs,
        ...patch.notificationPrefs,
      };
    }
    user.updatedAt = new Date().toISOString();

    return toPublicUser(user);
  }

  private issueTokens(user: UserRecord): AuthTokenBundle {
    const accessToken = signAccessToken(user, this.config);
    const { token: refreshToken, jti, expiresAt } = signRefreshToken(
      user.id,
      this.config,
    );
    this.store.refreshTokens.set(jti, {
      jti,
      userId: user.id,
      expiresAt,
      revoked: false,
    });
    return {
      user: toPublicUser(user),
      accessToken,
      refreshToken,
      expiresIn: this.config.jwtAccessTtlSeconds,
    };
  }
}
