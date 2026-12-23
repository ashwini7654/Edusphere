import { z } from "zod";

export const issueCertificateSchema = z.object({
  courseId: z.string().trim().min(1),
});
