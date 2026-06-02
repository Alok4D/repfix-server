import { UserRole } from '@prisma/client';
import express from 'express';
import auth from '../../middlewares/auth';
import { NotificationController } from './notification.controller';

const router = express.Router();

router.get('/my-notifications', auth(UserRole.ADMIN, UserRole.USER, UserRole.SUPER_ADMIN, UserRole.MANAGER, UserRole.EMPLOYEE), NotificationController.getMyNotifications);
router.patch('/mark-as-read/:id', auth(UserRole.ADMIN, UserRole.USER, UserRole.SUPER_ADMIN, UserRole.MANAGER, UserRole.EMPLOYEE), NotificationController.markAsRead);
router.patch('/mark-all-read', auth(UserRole.ADMIN, UserRole.USER, UserRole.SUPER_ADMIN, UserRole.MANAGER, UserRole.EMPLOYEE), NotificationController.markAllAsRead);

export const NotificationRoutes = router;
