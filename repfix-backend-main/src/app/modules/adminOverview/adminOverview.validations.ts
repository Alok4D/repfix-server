import { z } from "zod";

export const getAdminAnalyticsSchema = z.object({
  query: z.object({}).optional(),
});