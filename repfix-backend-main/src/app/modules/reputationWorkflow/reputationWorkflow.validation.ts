import { z } from 'zod';

const reputationWorkflowSchema = z.object({
  thread_id: z.string().min(1, 'Thread ID is required'),
  user_query: z.string().min(1, 'User query is required'),
  step: z.string().min(1, 'Step is required'),
  conversation_stage: z.string().min(1, 'Conversation stage is required'),
  next_question: z.string().nullable().optional(),
  is_waiting_for_user: z.boolean().optional(),
  is_complete: z.boolean().optional(),
  review_payload: z.any().nullable().optional(),
  available_platforms: z.any().nullable().optional(),
  final_report: z.any().nullable().optional(),
});

const createReputationWorkflowValidationSchema = z.union([
  reputationWorkflowSchema,
  z.object({
    data: reputationWorkflowSchema,
  }),
]);

const updateReputationWorkflowValidationSchema = z.union([
  reputationWorkflowSchema.partial(),
  z.object({
    data: reputationWorkflowSchema.partial(),
  }),
]);

export const ReputationWorkflowValidation = {
  createReputationWorkflowValidationSchema,
  updateReputationWorkflowValidationSchema,
};
