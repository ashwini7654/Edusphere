import type { NextFunction, Request, Response } from "express";
import { sendSuccess } from "../../lib/response";
import type { AssessmentsService } from "./service";

export class AssessmentsController {
  constructor(private readonly service: AssessmentsService) {}

  getById = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const data = this.service.getById(req.params.assessmentId, req.user!.userId);
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  };

  startAttempt = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const attempt = this.service.startAttempt(req.params.assessmentId, req.user!.userId);
      sendSuccess(res, attempt, 201);
    } catch (err) {
      next(err);
    }
  };

  submitAttempt = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const summary = this.service.submitAttempt(
        req.params.assessmentId,
        req.params.attemptId,
        req.user!.userId,
        req.body.answers,
      );
      sendSuccess(res, summary, 200);
    } catch (err) {
      next(err);
    }
  };
}
