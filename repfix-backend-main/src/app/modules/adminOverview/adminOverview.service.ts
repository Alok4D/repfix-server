import { prisma } from "../../prisma/prisma";

const adminOverviewAnalytics = async () => {
  const [
    totalUser,
    totalOrder,
    revenueData,
    refundedData,
    pendingOrders,
    inProgressOrders,
    completedOrders,
    refundRequestsCount,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.order.count(),
    prisma.payment.aggregate({
      _sum: { amount: true },
      where: { paymentStatus: "PAID" },
    }),
    prisma.payment.aggregate({
      _sum: { amount: true },
      where: { paymentStatus: "REFUNDED" },
    }),
    prisma.order.count({ where: { status: "PENDING" } }),
    prisma.order.count({ where: { status: "IN_PROGRESS" } }),
    prisma.order.count({ where: { status: "COMPLETED" } }),
    prisma.payment.count({ where: { paymentStatus: "REFUNDED" } }),
  ]);

  return {
    totalUser,
    refundedAmount: refundedData._sum.amount || 0,
    totalOrder,
    revenue: revenueData._sum.amount || 0,
    pendingOrders,
    inProgressOrders,
    completedOrders,
    refundRequestsCount,
  };
};

const getServicePerformance = async (query: Record<string, unknown>) => {
  const page = Number(query.page) > 0 ? Number(query.page) : 1;
  const limit = Number(query.limit) > 0 ? Number(query.limit) : 10;
  const skip = (page - 1) * limit;

  const [totalOrders, completedOrders, revenueData, refundsData] =
    await Promise.all([
      // Total Orders by Service
      prisma.order.groupBy({
        by: ["serviceName"],
        _count: { _all: true },
      }),
      // Completed Orders by Service
      prisma.order.groupBy({
        by: ["serviceName"],
        _count: { _all: true },
        where: { status: "COMPLETED" },
      }),
      // Revenue by Service (PAID)
      prisma.order.groupBy({
        by: ["serviceName"],
        _sum: { amount: true },
        where: { paymentStatus: "PAID" },
      }),
      // Refunds by Service (REFUNDED)
      prisma.order.groupBy({
        by: ["serviceName"],
        _sum: { amount: true },
        where: { paymentStatus: "REFUNDED" },
      }),
    ]);

  // Combine results into a single array
  const services = [...new Set(totalOrders.map((o) => o.serviceName))];

  const data = services.map((service) => {
    const total =
      totalOrders.find((o) => o.serviceName === service)?._count._all || 0;
    const completed =
      completedOrders.find((o) => o.serviceName === service)?._count._all || 0;
    const revenue =
      revenueData.find((o) => o.serviceName === service)?._sum.amount || 0;
    const refunds =
      refundsData.find((o) => o.serviceName === service)?._sum.amount || 0;

    return {
      serviceName: service,
      totalOrders: total,
      completed,
      revenue,
      refunds,
      netRevenue: revenue - refunds,
    };
  });

  const total = data.length;

  return {
    meta: {
      page,
      limit,
      total,
      totalPage: Math.ceil(total / limit),
    },
    data: data.slice(skip, skip + limit),
  };
};

const getRecentActivity = async () => {
  return await prisma.activityLog.findMany({
    take: 10,
    orderBy: { createdAt: "desc" },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          profilePicture: true,
        },
      },
    },
  });
};

export const AdminOverviewService = {
  adminOverviewAnalytics,
  getServicePerformance,
  getRecentActivity,
};
