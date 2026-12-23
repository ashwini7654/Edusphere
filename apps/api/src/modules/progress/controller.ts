import type { NextFunction, Request, Response } from "express";
import { sendSuccess } from "../../lib/response";
import type { ProgressService } from "./service";

export class ProgressController {
  constructor(private readonly service: ProgressService) {}

  getCourseProgress = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const progress = this.service.getCourseProgress(
        req.user!.userId,
        req.params.courseId,
      );
      sendSuccess(res, progress, 200);
    } catch (err) {
      next(err);
    }
  };

  completeLesson = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const progress = this.service.completeLesson(
        req.user!.userId,
        req.body.courseId,
        req.body.lessonId,
      );
      sendSuccess(res, progress, 200);
    } catch (err) {
      next(err);
    }
  };
}
