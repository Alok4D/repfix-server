import { z } from "zod";

export const getActivityLogSchema = z.object({
  query: z.object({}).optional(),
});