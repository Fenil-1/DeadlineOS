import { z } from "zod";

export const searchSchema = z.object({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
  sender: z.string().trim().max(200).optional(),
  subject: z.string().trim().max(200).optional(),
});
