/* eslint-disable @typescript-eslint/no-explicit-any */
import { prisma } from '../../prisma/prisma';
import { IReview } from './review.interface';

const createReview = async (userId: string, data: IReview) => {
  return prisma.review.create({
    data: {
      ...data,
      userId,
    },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          profilePicture: true,
          role: true,
        },
      },
    },
  });
};

const getAllReviews = async (query: any, userId?: string) => {
  const { page = 1, limit = 10, sortBy = 'createdAt', sortOrder = 'desc' } = query;
  const skip = (Number(page) - 1) * Number(limit);

  const where: any = userId ? { userId } : {};

  const [data, total] = await Promise.all([
    prisma.review.findMany({
      where,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            profilePicture: true,
            role: true,
            email: true,
          },
        },
      },
      orderBy: { [sortBy]: sortOrder },
      skip,
      take: Number(limit),
    }),
    prisma.review.count({ where }),
  ]);

  return {
    meta: {
      page: Number(page),
      limit: Number(limit),
      total,
      totalPage: Math.ceil(total / Number(limit)),
    },
    data,
  };
};

const getSingleReview = async (id: string) => {
  return prisma.review.findUnique({
    where: { id },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          profilePicture: true,
          role: true,
          email: true,
        },
      },
    },
  });
};

const updateReview = async (id: string, data: Partial<IReview>) => {
  return prisma.review.update({
    where: { id },
    data,
    include: {
      user: {
        select: {
          id: true,
          name: true,
          profilePicture: true,
          role: true,
        },
      },
    },
  });
};

const deleteReview = async (id: string) => {
  return prisma.review.delete({
    where: { id },
  });
};

export const ReviewService = {
  createReview,
  getAllReviews,
  getSingleReview,
  updateReview,
  deleteReview,
};
