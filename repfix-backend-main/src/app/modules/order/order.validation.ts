import z from "zod";
const createOrderValidationSchema = z.object({
  userId: z.string().optional(),
  workflowId: z.string().optional(),
  serviceName: z.string().optional(),
  assignedTo: z.string().optional(),
  amount: z.number().optional(),
});

const updateOrderValidationSchema = z.object({
  serviceName: z.string().optional(),
  status: z.enum(['PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']).optional(),
  paymentStatus: z.enum(['PAID', 'UNPAID', 'REFUNDED']).optional(),
  assignedTo: z.string().optional(),
  amount: z.number().optional(),
  adminNote: z.string().optional(),
});

export const OrderValidation = {
  createOrderValidationSchema,
  updateOrderValidationSchema,
};

