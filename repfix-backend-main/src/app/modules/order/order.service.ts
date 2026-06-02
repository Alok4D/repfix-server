/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable prefer-const */
import { UserRole } from '@prisma/client';
import ApiError from '../../errors/apiError';
import { prisma } from '../../prisma/prisma';
import { PrismaQueryBuilder } from '../../utils/QueryBuilder';
import { ActivityLogService } from '../activityLog/activityLog.service';
import { NotificationService } from '../notification/notification.service';

const createOrder = async (payload: any) => {
  let { userId, workflowId, serviceName, ipAddress, userAgent, userRole, ...orderData } =
    payload;

  // Prevent non-admins from adding adminNote during creation
  if (orderData.adminNote && userRole !== 'ADMIN' && userRole !== 'SUPER_ADMIN') {
    delete orderData.adminNote;
  }

  // If a workflowId is provided, fetch linked userData if not explicitly passed
  if (workflowId) {
    const workflow = await prisma.reputationWorkflow.findUnique({
      where: { id: workflowId },
    });

    if (!workflow) {
      throw new ApiError(404, 'Reputation Workflow not found');
    }

    if (!userId && workflow.userId) {
      userId = workflow.userId;
    }
    // If serviceName isn't provided, use the userQuery from the workflow
    if (!serviceName && workflow.userQuery) {
      serviceName = workflow.userQuery;
    }
  }

  if (!userId) {
    throw new ApiError(
      400,
      'User ID is required (separately or from workflow)',
    );
  }

  // Check for duplicate order to prevent multiple creations
  const existingOrder = await prisma.order.findFirst({
    where: {
      userId,
      workflowId: workflowId || null,
      serviceName: serviceName || 'Custom Service',
    },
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

  if (existingOrder) {
    return existingOrder;
  }

  const lastOrder = await prisma.order.findFirst({
    orderBy: { createdAt: 'desc' },
  });

  let nextId = 1;
  if (lastOrder && lastOrder.orderId.startsWith('ORD-')) {
    const lastNum = parseInt(lastOrder.orderId.split('-')[1]);
    if (!isNaN(lastNum)) {
      nextId = lastNum + 1;
    }
  }

  const orderId = `ORD-${nextId.toString().padStart(3, '0')}`;

  const result = await prisma.order.create({
    data: {
      ...orderData,
      userId,
      workflowId,
      amount: 30,

      serviceName: serviceName || 'Custom Service',
      orderId,
    },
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

  await ActivityLogService.createLog({
    userId: result.userId,
    module: 'ORDER',
    action: 'CREATE',
    message: 'Order created via public API',
    entityId: result.id,
    entityType: 'Order',
    ipAddress,
    userAgent,
  });

  // Send Notification to User
  await NotificationService.createNotification({
    userId: result.userId,
    title: 'Order Placed Successfully',
    message: `Your order #${result.orderId} for ${result.serviceName} has been placed.`,
    type: 'ORDER',
  });

  // Send Notification to Admins
  await NotificationService.notifyAdmins({
    title: 'New Order Received',
    message: `A new order #${result.orderId} has been placed by ${result.user.name}.`,
    type: 'ORDER',
  });

  return result;
};

const getAllOrders = async (query: Record<string, any>) => {
  const searchTerm = query.searchTerm;
  const filterQuery = { ...query };
  delete filterQuery.searchTerm;
  delete filterQuery.userRole;

  const qb = new PrismaQueryBuilder(filterQuery).filter().sort().paginate();

  const prismaQuery = qb.build() as any;
  delete prismaQuery.select; // Prisma does not allow both select and include in the same query.

  if (searchTerm) {
    prismaQuery.where = {
      ...prismaQuery.where,
      OR: [
        {
          orderId: {
            contains: searchTerm,
            mode: 'insensitive',
          },
        },
        {
          serviceName: {
            contains: searchTerm,
            mode: 'insensitive',
          },
        },
        {
          user: {
            OR: [
              {
                name: {
                  contains: searchTerm,
                  mode: 'insensitive',
                },
              },
              {
                email: {
                  contains: searchTerm,
                  mode: 'insensitive',
                },
              },
            ],
          },
        },
      ],
    };
  }

  const [data, total] = await Promise.all([
    prisma.order.findMany({
      ...prismaQuery,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            profilePicture: true,
          },
        },
        workflow: true,
        conversation: {
          select: {
            messages: {
              where: {
                isRead: false,
                sender: {
                  role: {
                    notIn: [UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.MANAGER, UserRole.EMPLOYEE]
                  }
                }
              },
              select: {
                id: true,
                sender: {
                  select: {
                    role: true
                  }
                }
              }
            }
          }
        }
      },
    }),
    prisma.order.count({ where: prismaQuery.where }),
  ]);

  return {
    meta: qb.getMeta(total),
    data: data.map((order: any) => {
      if (query.userRole !== 'ADMIN' && query.userRole !== 'SUPER_ADMIN') {
        delete order.adminNote;
      }

      // Calculate unread messages from the user (where sender role is USER)
      const unreadFromUser = order.conversation?.messages?.filter((msg: any) => msg.sender.role === 'USER') || [];
      order.unreadMessagesCount = unreadFromUser.length;
      delete order.conversation;

      return order;
    }),
  };
};

const getSingleOrder = async (id: string, userRole?: string, currentUserId?: string) => {
  const result = await prisma.order.findUnique({
    where: { id },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          profilePicture: true,
        },
      },
      workflow: true,
      conversation: {
        select: {
          messages: {
            where: {
              isRead: false,
              senderId: { not: currentUserId }
            },
            select: {
              id: true
            }
          }
        }
      }
    },
  });

  if (result && userRole !== 'ADMIN' && userRole !== 'SUPER_ADMIN') {
    delete (result as any).adminNote;
  }

  const unreadMessagesCount = (result as any)?.conversation?.messages?.length || 0;
  return { ...result, unreadMessagesCount };
};

const updateOrder = async (
  id: string,
  payload: any,
  performerId?: string,
  ipAddress?: string,
  userAgent?: string,
  userRole?: string,
) => {
  // Prevent non-admins from updating adminNote
  if (payload.adminNote !== undefined && userRole !== 'ADMIN' && userRole !== 'SUPER_ADMIN') {
    delete payload.adminNote;
  }

  // Capture old state for diffing
  const oldOrder = await prisma.order.findUnique({ where: { id } });

  const result = await prisma.order.update({
    where: { id },
    data: payload,
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          profilePicture: true,
        },
      },
      workflow: true,
    },
  });

  // Diffing logic
  const changes: any = {};
  if (payload.status && oldOrder?.status !== payload.status) {
    changes.status = { old: oldOrder?.status, new: payload.status };
  }
  if (payload.assignedTo && oldOrder?.assignedTo !== payload.assignedTo) {
    changes.assignedTo = {
      old: oldOrder?.assignedTo,
      new: payload.assignedTo,
    };
  }
  if (
    payload.paymentStatus &&
    oldOrder?.paymentStatus !== payload.paymentStatus
  ) {
    changes.paymentStatus = {
      old: oldOrder?.paymentStatus,
      new: payload.paymentStatus,
    };
  }

  if (payload.adminNote !== undefined && (oldOrder as any)?.adminNote !== payload.adminNote) {
    changes.adminNote = { old: (oldOrder as any)?.adminNote, new: payload.adminNote };
  }

  if (Object.keys(changes).length > 0) {
    let message = 'Order details updated';
    if (payload.status) {
      message = `Order status changed to ${payload.status}`;
    } else if (payload.assignedTo) {
      message = 'Order assigned to employee';
    }

    await ActivityLogService.createLog({
      userId: performerId as any,
      module: 'ORDER',
      action: payload.status ? 'STATUS_CHANGE' : 'UPDATE',
      message,
      entityId: result.id,
      entityType: 'Order',
      changes,
      ipAddress,
      userAgent,
    });

    // Send Notifications
    if (payload.status && oldOrder?.status !== payload.status) {
      await NotificationService.createNotification({
        userId: result.userId,
        title: 'Order Status Updated',
        message: `Order #${result.orderId} moved to ${payload.status}`,
        type: 'ORDER',
      });
    }

    if (payload.assignedTo && oldOrder?.assignedTo !== payload.assignedTo) {
      await NotificationService.createNotification({
        userId: result.userId,
        title: 'Order Update',
        message: `Your order #${result.orderId} has been assigned to an expert.`,
        type: 'ORDER',
      });
    }
  }

  return result;
};

const deleteOrder = async (id: string) => {
  return await prisma.order.delete({
    where: { id },
  });
};

const getOrdersByUser = async (userId: string, query: Record<string, any>) => {
  const searchTerm = query.searchTerm;
  const filterQuery: Record<string, any> = { ...query, userId }; // Force userId filter
  delete filterQuery.searchTerm;

  const qb = new PrismaQueryBuilder(filterQuery).filter().sort().paginate();

  const prismaQuery = qb.build() as any;
  delete prismaQuery.select;

  if (searchTerm) {
    prismaQuery.where = {
      ...prismaQuery.where,
      OR: [
        {
          orderId: {
            contains: searchTerm,
            mode: 'insensitive',
          },
        },
        {
          serviceName: {
            contains: searchTerm,
            mode: 'insensitive',
          },
        },
      ],
    };
  }

  const [data, total] = await Promise.all([
    prisma.order.findMany({
      ...prismaQuery,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            profilePicture: true,
          },
        },
        workflow: true,
        conversation: {
          select: {
            messages: {
              where: {
                isRead: false,
                senderId: { not: userId }
              },
              select: {
                id: true
              }
            }
          }
        }
      },
    }),
    prisma.order.count({ where: prismaQuery.where }),
  ]);

  return {
    meta: qb.getMeta(total),
    data: data.map((order: any) => {
      delete order.adminNote;
      order.unreadMessagesCount = order.conversation?.messages?.length || 0;
      delete order.conversation;
      return order;
    }),
  };
};

export const OrderService = {
  createOrder,
  getAllOrders,
  getOrdersByUser,
  getSingleOrder,
  updateOrder,
  deleteOrder,
};
