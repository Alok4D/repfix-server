import { z } from 'zod';

const createReviewZodSchema = z.object({
  rating: z.number({
  }).min(1).max(5),
  comment: z.string(),
});


const updateReviewZodSchema = z.object({
  rating: z.number().min(1).max(5).optional(),
  comment: z.string().optional(),
});


export const ReviewValidation = {
  createReviewZodSchema,
  updateReviewZodSchema,
};
