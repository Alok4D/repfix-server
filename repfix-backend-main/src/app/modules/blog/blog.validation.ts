import { z } from 'zod';

const tagsSchema = z.union([
  z.array(z.string().min(1, 'Tag cannot be empty')),
  z.string().min(1, 'Tags cannot be empty'),
]);

const booleanStringSchema = z.union([
  z.boolean(),
  z.enum(['true', 'false', '1', '0']),
]);

const createBlogValidationSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  content: z.string().min(1, 'Content is required'),
  image: z.string().url('Image must be a valid URL').optional(),
  isPublished: booleanStringSchema.optional(),
  tags: tagsSchema.optional(),
});

const updateBlogValidationSchema = z.object({
  title: z.string().min(1, 'Title cannot be empty').optional(),
  content: z.string().min(1, 'Content cannot be empty').optional(),
  image: z.union([z.string().url('Image must be a valid URL'), z.literal('')]).optional(),
  isPublished: booleanStringSchema.optional(),
  tags: tagsSchema.optional(),
});

export const blogValidation = {
  createBlogValidationSchema,
  updateBlogValidationSchema,
};
