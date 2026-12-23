import type { NextFunction, Request, Response } from "express";
import { sendSuccess } from "../../lib/response";
import { assertApprovalReviewer } from "../../middleware/policy";
import type { AiApprovalsService, ApprovalStatus } from "./approvals";
import type { AiService } from "./service";

export class AiController {
  constructor(
    private readonly service: AiService,
    private readonly approvals: AiApprovalsService,
  ) {}

  status = (_req: Request, res: Response): void => {
    sendSuccess(res, this.service.getStatus(), 200);
  };

  assist = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.service.assist(req.body, {
        requestId: req.requestId,
        userId: req.user?.userId,
        role: req.user?.role,
      });
      sendSuccess(res, result, 200);
    } catch (err) {
      next(err);
    }
  };

  listApprovals = (req: Request, res: Response, next: NextFunction): void => {
    try {
      assertApprovalReviewer(req.user!);
      const status = req.query.status as ApprovalStatus | undefined;
      sendSuccess(res, this.approvals.list(status), 200);
    } catch (err) {
      next(err);
    }
  };

  createProposal = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const record = this.approvals.propose(req.user!, req.body);
      sendSuccess(res, record, 201);
    } catch (err) {
      next(err);
    }
  };

  decideApproval = (req: Request, res: Response, next: NextFunction): void => {
    try {
      assertApprovalReviewer(req.user!);
      const updated = this.approvals.decide(
        req.params.id,
        req.user!,
        req.body.decision,
        req.body.decisionNote,
      );
      sendSuccess(res, updated, 200);
    } catch (err) {
      next(err);
    }
  };
}
