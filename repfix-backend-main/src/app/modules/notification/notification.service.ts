import { UserRole } from '@prisma/client';
import { sendNotification } from '../../../socket/socket';
import { prisma } from '../../prisma/prisma';

export const createNotification = async (data: {
  userId: string;
  title: string;
  message: string;
  type: string;
}) => {
  const result = await prisma.notification.create({
    data,
  });

  // Emit real-time notification
  sendNotification(data.userId, result);

  return result;
};

export const notifyAdmins = async (data: {
  title: string;
  message: string;
  type: string;
}) => {
  const admins = await prisma.user.findMany({
    where: {
      role: { in: [UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.MANAGER, UserRole.EMPLOYEE] },
    },
  });

  for (const admin of admins) {
    const notification = await prisma.notification.create({
      data: {
        ...data,
        userId: admin.id,
      },
    });
    sendNotification(admin.id, notification);
  }
};

export const getMyNotifications = async (userId: string) => {
  return await prisma.notification.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
  });
};

export const markAsRead = async (notificationId: string) => {
  return await prisma.notification.update({
    where: { id: notificationId },
    data: { isRead: true },
  });
};

export const markAllAsRead = async (userId: string) => {
  return await prisma.notification.updateMany({
    where: { userId, isRead: false },
    data: { isRead: true },
  });
};

export const NotificationService = {
  createNotification,
  notifyAdmins,
  getMyNotifications,
  markAsRead,
  markAllAsRead,
};
