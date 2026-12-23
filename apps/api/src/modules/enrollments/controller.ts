import type { NextFunction, Request, Response } from "express";
import { sendSuccess } from "../../lib/response";
import type { EnrollmentsService } from "./service";

export class EnrollmentsController {
  constructor(private readonly service: EnrollmentsService) {}

  enroll = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const record = this.service.enroll(req.user!.userId, req.body.courseId);
      sendSuccess(res, record, 201);
    } catch (err) {
      next(err);
    }
  };

  listMine = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const items = this.service.listForUser(req.user!.userId);
      sendSuccess(res, items, 200);
    } catch (err) {
      next(err);
    }
  };
}
