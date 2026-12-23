import type { NextFunction, Request, Response } from "express";
import type { AppConfig } from "../../config/env";
import { sendSuccess } from "../../lib/response";
import {
  ACCESS_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
} from "../../middleware/auth";
import type { AuthService } from "./service";

export class AuthController {
  constructor(
    private readonly service: AuthService,
    private readonly config: AppConfig,
  ) {}

  private setAuthCookies(res: Response, accessToken: string, refreshToken: string): void {
    const base = {
      httpOnly: true,
      sameSite: "lax" as const,
      secure: this.config.cookieSecure,
      path: "/",
    };
    res.cookie(ACCESS_COOKIE_NAME, accessToken, {
      ...base,
      maxAge: this.config.jwtAccessTtlSeconds * 1000,
    });
    res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
      ...base,
      maxAge: this.config.jwtRefreshTtlSeconds * 1000,
    });
  }

  private clearAuthCookies(res: Response): void {
    res.clearCookie(ACCESS_COOKIE_NAME, { path: "/" });
    res.clearCookie(REFRESH_COOKIE_NAME, { path: "/" });
  }

  signup = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const bundle = this.service.signup(req.body);
      this.setAuthCookies(res, bundle.accessToken, bundle.refreshToken);
      sendSuccess(res, bundle, 201);
    } catch (err) {
      next(err);
    }
  };

  login = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const bundle = this.service.login(req.body);
      this.setAuthCookies(res, bundle.accessToken, bundle.refreshToken);
      sendSuccess(res, bundle, 200);
    } catch (err) {
      next(err);
    }
  };

  refresh = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const token =
        req.body?.refreshToken ?? req.cookies?.[REFRESH_COOKIE_NAME];
      const bundle = this.service.refresh(token);
      this.setAuthCookies(res, bundle.accessToken, bundle.refreshToken);
      sendSuccess(res, bundle, 200);
    } catch (err) {
      next(err);
    }
  };

  logout = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const token =
        req.body?.refreshToken ?? req.cookies?.[REFRESH_COOKIE_NAME];
      this.service.logout(token);
      this.clearAuthCookies(res);
      sendSuccess(res, { loggedOut: true }, 200);
    } catch (err) {
      next(err);
    }
  };

  me = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const user = this.service.getMe(req.user!.userId);
      sendSuccess(res, user, 200);
    } catch (err) {
      next(err);
    }
  };

  updateMe = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const user = this.service.updateMe(req.user!.userId, req.body);
      sendSuccess(res, user, 200);
    } catch (err) {
      next(err);
    }
  };
}
