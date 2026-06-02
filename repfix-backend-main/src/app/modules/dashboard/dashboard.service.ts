import { OrderStatus, PaymentStatus } from "@prisma/client";
import { prisma } from "../../prisma/prisma";

const getUserDashboardAnalytics = async (userId: string) => {

  const [
    totalOrder,
    pendingOrders,
    inProgressOrders,
    completedOrders,
    cancelledOrders,
    walletData,
    requiresActionCount,
    recentOrders,
    recentPayments
  ] = await Promise.all([
    prisma.order.count({ where: { userId } }),
    prisma.order.count({ where: { userId, status: OrderStatus.PENDING } }),
    prisma.order.count({ where: { userId, status: OrderStatus.IN_PROGRESS } }),
    prisma.order.count({ where: { userId, status: OrderStatus.COMPLETED } }),
    prisma.order.count({ where: { userId, status: OrderStatus.CANCELLED } }),
    prisma.payment.aggregate({
      _sum: { amount: true },
      where: { userId, paymentStatus: PaymentStatus.PAID },
    }),
    prisma.reputationWorkflow.count({
      where: { userId, isWaitingForUser: true }
    }),
    prisma.order.findMany({
      where: { userId },
      take: 5,
      orderBy: { createdAt: "desc" },
      include: {
        workflow: true,
      }
    }),
    prisma.payment.findMany({
      where: { userId },
      take: 5,
      orderBy: { createdAt: "desc" },
      include: {
        order: {
          select: {
            orderId: true,
            serviceName: true
          }
        }
      }
    })
  ]);

  return {
    totalBalance: walletData._sum.amount || 0,
    totalOrder,
    pendingOrders,
    inProgressOrders,
    completedOrders,
    cancelledOrders,
    activeOrders: pendingOrders + inProgressOrders,
    requiresAction: requiresActionCount,
    recentOrders,
    recentPayments
  };
};

export const DashboardService = {
  getUserDashboardAnalytics,
};
