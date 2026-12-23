import { z } from "zod";

export const submitAttemptSchema = z.object({
  answers: z.record(z.string().min(1), z.string().min(1)).default({}),
});
