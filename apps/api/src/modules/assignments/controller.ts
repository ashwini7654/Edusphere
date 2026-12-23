import type { NextFunction, Request, Response } from "express";
import { sendSuccess } from "../../lib/response";
import type { AssignmentsService } from "./service";

export class AssignmentsController {
  constructor(private readonly service: AssignmentsService) {}

  getAssignment = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const data = this.service.getAssignment(req.params.assignmentId, req.user!.userId);
      sendSuccess(res, data, 200);
    } catch (err) {
      next(err);
    }
  };

  submit = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const submission = this.service.submit(
        req.params.assignmentId,
        req.user!.userId,
        req.body,
      );
      sendSuccess(res, submission, 201);
    } catch (err) {
      next(err);
    }
  };

  listQueue = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const items = this.service.listQueue(req.query.status as string | undefined);
      sendSuccess(res, items, 200);
    } catch (err) {
      next(err);
    }
  };

  grade = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const updated = this.service.grade(
        req.params.submissionId,
        req.user!.userId,
        req.body,
      );
      sendSuccess(res, updated, 200);
    } catch (err) {
      next(err);
    }
  };
}
