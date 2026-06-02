/* eslint-disable @typescript-eslint/no-unused-vars */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { Request, Response } from 'express';
import config from '../../config';
import catchAsync from '../../utils/catchAsync';
import { jwtHelper } from '../../utils/JwtHelper';
import sendResponse from '../../utils/sendResponse';
import { ReviewService } from './review.service';

const createReview = catchAsync(
  async (req: Request & { user?: any }, res: Response) => {
    const user = req.user;
    const result = await ReviewService.createReview(user.userId, req.body);

    sendResponse(res, {
      statusCode: 201,
      success: true,
      message: 'Review created successfully',
      data: result,
    });
  },
);

const getAllReviews = catchAsync(async (req: Request, res: Response) => {
  let userId = undefined;

  const token = req.headers.authorization;
  if (token) {
    try {
      const decoded = jwtHelper.verifyToken(
        token,
        config.jwt.accessToken as string,
      );
      userId = (decoded as any).userId;
    } catch (error: any) {
      // If token is invalid, we don't throw error, just proceed without userId filter
    }
  }

  const result = await ReviewService.getAllReviews(req.query, userId);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Reviews retrieved successfully',
    meta: result.meta,
    data: result.data,
  });
});

const getSingleReview = catchAsync(async (req: Request, res: Response) => {
  const result = await ReviewService.getSingleReview(req.params.id);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Review retrieved successfully',
    data: result,
  });
});

const updateReview = catchAsync(async (req: Request, res: Response) => {
  const result = await ReviewService.updateReview(req.params.id, req.body);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Review updated successfully',
    data: result,
  });
});

const deleteReview = catchAsync(async (req: Request, res: Response) => {
  const result = await ReviewService.deleteReview(req.params.id);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Review deleted successfully',
    data: result,
  });
});

export const ReviewController = {
  createReview,
  getAllReviews,
  getSingleReview,
  updateReview,
  deleteReview,
};
