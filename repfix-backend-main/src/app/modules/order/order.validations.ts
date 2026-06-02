import { z } from "zod";

export const getOrderSchema = z.object({
  query: z.object({}).optional(),
});