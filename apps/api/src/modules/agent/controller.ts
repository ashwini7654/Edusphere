import type { NextFunction, Request, Response } from "express";
import { sendSuccess } from "../../lib/response";
import type { CoursePublishAgentWorkflow } from "./workflow";

export class AgentController {
  constructor(private readonly workflow: CoursePublishAgentWorkflow) {}

  startCoursePublish = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const { state, deduplicated } = this.workflow.start(req.user!, req.body);
      sendSuccess(res, state, deduplicated ? 200 : 201, { deduplicated });
    } catch (err) {
      next(err);
    }
  };

  getWorkflow = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const state = this.workflow.getByRunId(req.params.runId);
      sendSuccess(res, state, 200);
    } catch (err) {
      next(err);
    }
  };

  resumeWorkflow = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const state = this.workflow.resume(req.params.runId, req.user!);
      sendSuccess(res, state, 200);
    } catch (err) {
      next(err);
    }
  };
}
