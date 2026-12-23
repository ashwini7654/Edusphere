import type { NextFunction, Request, Response } from "express";
import { sendSuccess } from "../../lib/response";
import type { CourseStatus } from "../../types/domain";
import type { CoursesService } from "./service";

export class CoursesController {
  constructor(private readonly service: CoursesService) {}

  list = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const result = this.service.list(
        {
          q: req.query.q as string | undefined,
          category: req.query.category as string | undefined,
          difficulty: req.query.difficulty as string | undefined,
          status: req.query.status as CourseStatus | undefined,
          page: Number(req.query.page ?? 1),
          limit: Number(req.query.limit ?? 12),
        },
        req.user?.role,
      );
      sendSuccess(res, result.items, 200, { pagination: result.pagination });
    } catch (err) {
      next(err);
    }
  };

  getById = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const course = this.service.getById(req.params.courseId, req.user?.role);
      sendSuccess(res, course, 200);
    } catch (err) {
      next(err);
    }
  };

  create = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const course = this.service.create(req.body, req.user!.userId);
      sendSuccess(res, course, 201);
    } catch (err) {
      next(err);
    }
  };

  update = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const course = this.service.update(req.params.courseId, req.body, req.user);
      sendSuccess(res, course, 200);
    } catch (err) {
      next(err);
    }
  };

  setStatus = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const course = this.service.setStatus(
        req.params.courseId,
        req.body.status,
        req.user,
      );
      sendSuccess(res, course, 200);
    } catch (err) {
      next(err);
    }
  };

  addTopic = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const topic = this.service.addTopic(req.params.courseId, req.body, req.user);
      sendSuccess(res, topic, 201);
    } catch (err) {
      next(err);
    }
  };

  addLesson = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const lesson = this.service.addLesson(
        req.params.courseId,
        req.params.topicId,
        req.body,
        req.user,
      );
      sendSuccess(res, lesson, 201);
    } catch (err) {
      next(err);
    }
  };
}
