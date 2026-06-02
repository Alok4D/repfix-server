/* eslint-disable @typescript-eslint/no-explicit-any */
import { Request, Response } from "express";
import catchAsync from "../../utils/catchAsync";
import sendResponse from "../../utils/sendResponse";
import { DashboardService } from "./dashboard.service";

const getUserDashboardAnalytics = catchAsync(async (req: Request, res: Response) => {
  const user = (req as any).user;
  const result = await DashboardService.getUserDashboardAnalytics(user.userId);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "User dashboard analytics retrieved successfully",
    data: result,
  });
});

export const DashboardController = {
  getUserDashboardAnalytics,
};
