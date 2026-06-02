import { Request, Response } from "express";
import catchAsync from "../../utils/catchAsync";
import sendResponse from "../../utils/sendResponse";
import * as AdminOverviewService from "./adminOverview.service";

export const adminOverviewAnalytics = catchAsync(async (req: Request, res: Response) => {
  const result = await AdminOverviewService.AdminOverviewService.adminOverviewAnalytics();

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Admin overview analytics retrieved successfully",
    data: result,
  });
});

export const getServicePerformance = catchAsync(async (req: Request, res: Response) => {
  const result = await AdminOverviewService.AdminOverviewService.getServicePerformance(req.query);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Service performance analytics retrieved successfully",
    data: result.data,
    meta: result.meta,
  });
});

export const getRecentActivity = catchAsync(async (req: Request, res: Response) => {
  const result = await AdminOverviewService.AdminOverviewService.getRecentActivity();

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Recent activity retrieved successfully",
    data: result,
  });
});

export const AdminOverviewController = {
  adminOverviewAnalytics,
  getServicePerformance,
  getRecentActivity,
};
