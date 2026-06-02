/* eslint-disable @typescript-eslint/no-explicit-any */
import { UserRole, UserStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { Request } from 'express';
import ApiError from '../../errors/apiError';
import { prisma } from '../../prisma/prisma';
import { PrismaQueryBuilder } from '../../utils/QueryBuilder';
import { ActivityLogService } from '../activityLog/activityLog.service';

const defaultPermissions = {
  users: {
    viewUsers: false,
    suspendUsers: false,
  },
  orders: {
    viewAllOrders: false,
    updateOrderStatus: false,
    cancelOrders: false,
  },
  payments: {
    viewTransactions: false,
    refundPayments: false,
  },
};

export const createEmployee = async (req: Request) => {
  const { name, email, password, role, status, permissions } = req.body;

  const isExistingUser = await prisma.user.findUnique({
    where: { email },
  });

  if (isExistingUser) {
    throw new ApiError(403, 'User already exists with this email!');
  }

  const hashPassword = password ? await bcrypt.hash(password, 10) : await bcrypt.hash('123456', 10);

  const result = await prisma.user.create({
    data: {
      name,
      email,
      password: hashPassword,
      role: role as UserRole,
      status: (status as UserStatus) ?? UserStatus.ACTIVE,
      permissions: permissions || defaultPermissions,
      profilePicture:
        'https://i.ibb.co.com/q2gwGfV/356306451-54b19ada-d53e-4ee9-8882-9dfed1bf1396.jpg',
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      status: true,
      permissions: true,
      createdAt: true,
    }
  });

  const performerUser = (req as any).user;
  await ActivityLogService.createLog({
    userId: performerUser?.userId,
    module: 'EMPLOYEE',
    action: 'CREATE',
    message: `Created new employee ${name} with role ${role}`,
    entityId: result.id,
    entityType: 'User',
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });

  return result;
};

export const getAllEmployees = async (query: Record<string, any>) => {
  const qb = new PrismaQueryBuilder(query)
    .filter()
    .search(['name', 'email'])
    .sort()
    .fields()
    .paginate();

  const baseQuery = qb.build();

  const employeeRoles: UserRole[] = ['SUPER_ADMIN', 'ADMIN', 'EMPLOYEE', 'MANAGER'];

  // Add role filter to only get employees/admins
  const prismaQuery = {
    ...baseQuery,
    where: {
      ...baseQuery.where,
      role: { in: employeeRoles }
    }
  };

  const [data, total] = await Promise.all([
    prisma.user.findMany({
      ...prismaQuery,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        permissions: true,
        profilePicture: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    prisma.user.count({ where: prismaQuery.where }),
  ]);

  return {
    meta: qb.getMeta(total),
    data,
  };
};

export const getSingleEmployee = async (id: string) => {
  const employee = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      status: true,
      permissions: true,
      profilePicture: true,
      createdAt: true,
      updatedAt: true,
      // For Assigned Orders
      orders: {
        orderBy: { createdAt: 'desc' }
      },
      // For Recent Activity
      activityLogs: {
        orderBy: { createdAt: 'desc' },
        take: 10
      }
    }
  });

  if (!employee) {
    throw new ApiError(404, 'Employee not found');
  }

  // Double check if this user is actually an employee role
  const employeeRoles = ['SUPER_ADMIN', 'ADMIN', 'EMPLOYEE', 'MANAGER'];
  if (!employeeRoles.includes(employee.role)) {
    throw new ApiError(400, 'User is not an employee');
  }

  return employee;
};

export const updateEmployee = async (id: string, req: Request) => {
  const { name, email, password, role, status, permissions } = req.body;

  const existingUser = await prisma.user.findUnique({
    where: { id },
  });

  if (!existingUser) {
    throw new ApiError(404, 'Employee not found');
  }

  const updateData: any = {};
  if (name) updateData.name = name;
  if (email) updateData.email = email;
  if (role) updateData.role = role as UserRole;
  if (status) updateData.status = status as UserStatus;
  if (permissions !== undefined) updateData.permissions = permissions;

  if (password) {
    updateData.password = await bcrypt.hash(password, 10);
  }

  const result = await prisma.user.update({
    where: { id },
    data: updateData,
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      status: true,
      permissions: true,
      createdAt: true,
      updatedAt: true,
    }
  });

  const performerUser = (req as any).user;
  await ActivityLogService.createLog({
    userId: performerUser?.userId,
    module: 'EMPLOYEE',
    action: 'UPDATE',
    message: `Updated employee ${name || existingUser.name}`,
    entityId: result.id,
    entityType: 'User',
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });

  return result;
};

export const deleteEmployee = async (id: string, req: Request) => {
  const existingUser = await prisma.user.findUnique({
    where: { id },
  });

  if (!existingUser) {
    throw new ApiError(404, 'Employee not found');
  }

  const result = await prisma.user.delete({
    where: { id },
  });

  const performerUser = (req as any).user;
  await ActivityLogService.createLog({
    userId: performerUser?.userId,
    module: 'EMPLOYEE',
    action: 'DELETE',
    message: `Deleted employee ${existingUser.name}`,
    entityId: id,
    entityType: 'User',
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });

  return { id: result.id, email: result.email };
};
