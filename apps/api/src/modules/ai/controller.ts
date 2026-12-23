import type { NextFunction, Request, Response } from "express";
import { sendSuccess } from "../../lib/response";
import type { AiService } from "./service";

export class AiController {
  constructor(private readonly service: AiService) {}

  status = (_req: Request, res: Response): void => {
    sendSuccess(res, this.service.getStatus(), 200);
  };

  assist = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.service.assist(req.body, {
        requestId: req.requestId,
        userId: req.user?.userId,
      });
      sendSuccess(res, result, 200);
    } catch (err) {
      next(err);
    }
  };
}
