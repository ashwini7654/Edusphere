import type { NextFunction, Request, Response } from "express";
import { sendSuccess } from "../../lib/response";
import type { NotificationsService } from "./service";

export class NotificationsController {
  constructor(private readonly service: NotificationsService) {}

  list = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const result = this.service.listForUser(
        req.user!.userId,
        Boolean(req.query.unreadOnly),
      );
      sendSuccess(res, result.items, 200, { unreadCount: result.unreadCount });
    } catch (err) {
      next(err);
    }
  };

  markRead = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const item = this.service.markRead(req.user!.userId, req.params.notificationId);
      sendSuccess(res, item, 200);
    } catch (err) {
      next(err);
    }
  };

  markAllRead = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const result = this.service.markAllRead(req.user!.userId);
      sendSuccess(res, result, 200);
    } catch (err) {
      next(err);
    }
  };
}
