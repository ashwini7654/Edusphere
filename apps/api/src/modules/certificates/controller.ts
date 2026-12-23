import type { NextFunction, Request, Response } from "express";
import { sendSuccess } from "../../lib/response";
import type { CertificatesService } from "./service";

export class CertificatesController {
  constructor(private readonly service: CertificatesService) {}

  listMine = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const certs = this.service.listMine(req.user!.userId);
      sendSuccess(res, certs, 200);
    } catch (err) {
      next(err);
    }
  };

  checkEligibility = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const result = this.service.checkEligibility(req.user!.userId, req.params.courseId);
      sendSuccess(res, result, 200);
    } catch (err) {
      next(err);
    }
  };

  issue = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const cert = this.service.issue(req.user!.userId, req.body.courseId);
      sendSuccess(res, cert, 201);
    } catch (err) {
      next(err);
    }
  };

  verify = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const result = this.service.verify(req.params.code);
      sendSuccess(res, result, 200);
    } catch (err) {
      next(err);
    }
  };
}
