import { z } from "zod";

const topicEnum = z.enum([
  "Sales / pricing question",
  "Technical support",
  "Press / media inquiry",
  "Partnership / affiliate",
  "Compliance / data request",
  "Other",
]);

const createContactZodSchema = z.object({
  name: z.string().min(1, "Name is required"),
  email: z.string().email("Invalid email"),
  topic: topicEnum,
  message: z
    .string()
    .min(1, "Message is required")
    .max(1000, "Message must be at most 1000 characters"),
});

export const ContactValidation = {
  createContactZodSchema,
};
