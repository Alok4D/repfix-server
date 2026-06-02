import { z } from 'zod';

const createEmployeeValidationSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  email: z.string().email('Invalid email format'),
  password: z.string().min(6, 'Password must be at least 6 characters').optional(),
  role: z.enum(['SUPER_ADMIN', 'ADMIN', 'EMPLOYEE', 'MANAGER']),
  status: z.enum(['ACTIVE', 'INACTIVE', 'SUSPENDED']).optional(),
  permissions: z.any().optional(),
});

const updateEmployeeValidationSchema = z.object({
  name: z.string().min(1).optional(),
  email: z.string().email().optional(),
  password: z.string().min(6).optional(),
  role: z.enum(['SUPER_ADMIN', 'ADMIN', 'EMPLOYEE', 'MANAGER']).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE', 'SUSPENDED']).optional(),
  permissions: z.any().optional(),
});

export const employeeValidation = {
  createEmployeeValidationSchema,
  updateEmployeeValidationSchema,
};
