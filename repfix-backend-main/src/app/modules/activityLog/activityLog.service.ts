import { ActivityAction, ActivityModule } from "@prisma/client";
import { prisma } from "../../prisma/prisma";
import { PrismaQueryBuilder } from "../../utils/QueryBuilder";

export type IActivityLogPayload = {
  userId?: string;
  module: ActivityModule;
  action: ActivityAction;
  message?: string;
  entityId?: string;
  entityType?: string;
  changes?: any;
  ipAddress?: string;
  userAgent?: string;
};

const createLog = async (data: IActivityLogPayload) => {
  return await prisma.activityLog.create({
    data,
  });
};

const getAllLogs = async (query: Record<string, any>) => {
  const qb = new PrismaQueryBuilder(query)
    .filter()
    .search(['message', 'entityId', 'ipAddress'])
    .sort()
    .paginate();

  const prismaQuery = qb.build();
  delete (prismaQuery as any).select;

  const [data, total] = await Promise.all([
    prisma.activityLog.findMany({
      ...(prismaQuery as any),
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
    }),
    prisma.activityLog.count({ where: prismaQuery.where }),
  ]);

  return {
    meta: qb.getMeta(total),
    data,
  };
};

const getSingleLog = async (id: string) => {
  return await prisma.activityLog.findUnique({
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
    },
  });
};

export const ActivityLogService = {
  createLog,
  getAllLogs,
  getSingleLog,
};