import { UserRole } from '@prisma/client';
import { Router } from 'express';
import auth from '../../middlewares/auth';
import { PaymentController } from './payment.controller';

const router = Router();

router.get(
  '/',
  auth(
    UserRole.SUPER_ADMIN,
    UserRole.ADMIN,
    UserRole.MANAGER,
    UserRole.EMPLOYEE,
  ),
  PaymentController.getAllPayments,
);

router.get(
  '/my-payments',
  auth(
    UserRole.SUPER_ADMIN,
    UserRole.ADMIN,
    UserRole.MANAGER,
    UserRole.EMPLOYEE,
    UserRole.USER,
  ),
  PaymentController.getPaymentsByUser,
);

router.get(
  '/:paymentId',
  auth(
    UserRole.SUPER_ADMIN,
    UserRole.ADMIN,
    UserRole.MANAGER,
    UserRole.EMPLOYEE,
    UserRole.USER,
  ),
  PaymentController.getSinglePayment,
);

router.post(
  '/create-checkout-session',
  auth(
    UserRole.SUPER_ADMIN,
    UserRole.ADMIN,
    UserRole.MANAGER,
    UserRole.EMPLOYEE,
    UserRole.USER,
  ),
  PaymentController.createCheckoutSession,
);

// Admin only: refund a payment (full or partial)
// Body: { amount?: number }  — omit `amount` for full refund, pass a number for partial
router.post(
  '/:paymentId/refund',
  auth(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.MANAGER, UserRole.EMPLOYEE),
  PaymentController.refundPayment,
);

export const PaymentRoutes = router;
