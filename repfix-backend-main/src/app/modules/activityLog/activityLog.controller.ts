import { Request, Response } from "express";
import catchAsync from "../../utils/catchAsync";
import sendResponse from "../../utils/sendResponse";
import * as ActivityLogService from "./activityLog.service";

export const getAllLogs = catchAsync(async (req: Request, res: Response) => {
  const result = await ActivityLogService.ActivityLogService.getAllLogs(req.query);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Activity logs retrieved successfully",
    meta: result.meta,
    data: result.data,
  });
});

export const getSingleLog = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await ActivityLogService.ActivityLogService.getSingleLog(id);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Activity log retrieved successfully",
    data: result,
  });
});

export const ActivityLogController = {
  getAllLogs,
  getSingleLog,
};