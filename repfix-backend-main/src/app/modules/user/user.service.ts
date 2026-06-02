/* eslint-disable @typescript-eslint/consistent-indexed-object-style */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";
import { Request } from "express";
import ApiError from "../../errors/apiError";
import { prisma } from "../../prisma/prisma";
import { PrismaQueryBuilder } from "../../utils/QueryBuilder";
import { fileUpload } from "../../utils/fileUpload";
// import { unUsedPass } from '../../utils/passTsValidation';
import { ActivityLogService } from "../activityLog/activityLog.service";
import { userSelect } from "./user.utils";

export const createUser = async (req: Request) => {
  const { password } = req.body;

  const isExistingUser = await prisma.user.findUnique({
    where: {
      email: req.body.email,
    },
  });

  if (!password) {
    throw new ApiError(500, "password is required");
  }

  const hashPassword = await bcrypt.hash(password, 10);

  if (isExistingUser) {
    throw new ApiError(403, "User already exists!");
  }

  const result = await prisma.user.create({
    data: {
      name: req.body.name,
      email: req.body.email,
      password: hashPassword,
      role: req.body.role ?? UserRole.USER,
      profilePicture:
        "https://i.ibb.co.com/q2gwGfV/356306451-54b19ada-d53e-4ee9-8882-9dfed1bf1396.jpg",
    },
  });

  await ActivityLogService.createLog({
    userId: result.id,
    module: "USER",
    action: "CREATE",
    message: "New user registration",
    entityId: result.id,
    entityType: "User",
    ipAddress: req.ip,
    userAgent: req.headers["user-agent"],
  });

  return result;
};

export const findUserById = async (id: string) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id },
      include: {
        orders: {
          orderBy: { createdAt: "desc" },
        },

        payments: {
          select: {
            userId: true,
            orderId: true,
            paymentStatus: true,
            amount: true,
            currency: true,
            transactionId: true,
            gateway: true,
            createdAt: true,
            updatedAt: true,
          },
          orderBy: { createdAt: "desc" },
        },
      },
    });
    if (!user) {
      throw new ApiError(404, "User not found");
    }

    const walletBalance = user.payments.reduce((acc, payment) => {
      return payment.paymentStatus === "PAID"
        ? acc + (payment.amount || 0)
        : acc;
    }, 0);

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { password, payments, ...userWithoutPassword } = user;

    return {
      ...userWithoutPassword,
      walletBalance: walletBalance,
      walletLedger: user.payments || [],
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(500, `Error finding user: ${error}`);
  }
};

export const getAllUsers = async (query: Record<string, any>) => {
  const qb = new PrismaQueryBuilder(query)
    .filter()
    .search(["name", "email"])
    .sort()
    .fields()
    .paginate();

  const prismaQuery = qb.build();

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      ...prismaQuery,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        profilePicture: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: { orders: true },
        },
      },
    }),
    prisma.user.count({ where: prismaQuery.where }),
  ]);

  const formattedData = users.map((user) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    profilePicture: user.profilePicture,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    orders: user._count.orders,
    wallet: 0,
  }));

  return {
    meta: qb.getMeta(total),
    data: formattedData,
  };
};

export const getSingleUser = async (userId: string) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      orders: {
        orderBy: { createdAt: "desc" },
      },
      payments: {
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  const totalSpent = user.payments.reduce((acc, payment) => {
    return payment.paymentStatus === "PAID" ? acc + (payment.amount || 0) : acc;
  }, 0);

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { password, ...userWithoutPassword } = user;

  return {
    ...userWithoutPassword,
    totalSpent: totalSpent,
    walletBalance: totalSpent, // Added for UI compatibility
    walletLedger: user.payments || [],
  };
};

export const userUpdateProfile = async (userId: string, req: Request) => {
  const { name, oldPassword, newPassword, phone, image, profilePicture } =
    req.body;

  const user = await prisma.user.findUnique({
    where: { id: userId },
  });

  if (!user) {
    throw new Error("User not found");
  }

  const updateData: any = {};

  // update name
  if (name) {
    updateData.name = name;
  }

  if (phone) {
    updateData.Phone = phone;
  }

  const profileImage = getProfileImageFile(req);

  if (profileImage) {
    const uploadedImage = await fileUpload.uploadToCloudinary(profileImage);
    const secureUrl = (uploadedImage as any)?.secure_url;

    if (!secureUrl) {
      throw new ApiError(500, "Profile image upload failed");
    }

    updateData.profilePicture = secureUrl;
  } else if (profilePicture !== undefined || image !== undefined) {
    updateData.profilePicture = profilePicture || image || null;
  }

  // update password
  if (oldPassword && newPassword) {
    if (!user.password) {
      throw new Error("Password not set for this user");
    }

    const isMatch = await bcrypt.compare(oldPassword, user.password);

    if (!isMatch) {
      throw new Error("Old password is incorrect");
    }

    updateData.password = await bcrypt.hash(newPassword, 10);
  }

  const updatedUser = await prisma.user.update({
    where: { id: userId },
    data: updateData,
    select: userSelect,
  });

  // Diffing logic
  const changes: any = {};
  if (name && user.name !== name) {
    changes.name = { old: user.name, new: name };
  }
  if (phone && (user as any).Phone !== phone) {
    changes.phone = { old: (user as any).Phone, new: phone };
  }
  if (
    updateData.profilePicture &&
    user.profilePicture !== updateData.profilePicture
  ) {
    changes.profilePicture = {
      old: user.profilePicture,
      new: updateData.profilePicture,
    };
  }

  if (Object.keys(changes).length > 0) {
    const performer = (req as any).user;
    await ActivityLogService.createLog({
      userId: performer?.userId || userId,
      module: "USER",
      action: "UPDATE",
      message: "User profile updated",
      entityId: updatedUser.id,
      entityType: "User",
      changes,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    });
  }

  return updatedUser;
};

export const getProfileImageFile = (req: Request) => {
  if (req.file) {
    return req.file;
  }

  const files = req.files as
    | { [fieldname: string]: Express.Multer.File[] }
    | undefined;

  return files?.image?.[0] || files?.profilePicture?.[0];
};

export const deleteUser = async (userId: string) => {
  return prisma.user.delete({
    where: { id: userId },
  });
};


