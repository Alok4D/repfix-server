/* eslint-disable @typescript-eslint/no-explicit-any */
import { Request, Response } from 'express';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { ReputationWorkflowService } from './reputationWorkflow.service';

const saveWorkflow = catchAsync(async (req: Request, res: Response) => {
  const result = await ReputationWorkflowService.saveWorkflow(
    req.body,
    (req as any).user.userId,
  );

  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: 'Reputation workflow saved successfully',
    data: result,
  });
});

const getAllWorkflows = catchAsync(async (req: Request, res: Response) => {
  const result = await ReputationWorkflowService.getAllWorkflows(
    (req as any).user,
  );

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Reputation workflows retrieved successfully',
    data: result,
  });
});

const getSingleWorkflow = catchAsync(async (req: Request, res: Response) => {
  const result = await ReputationWorkflowService.getSingleWorkflow(
    req.params.id,
  );

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Reputation workflow retrieved successfully',
    data: result,
  });
});

const updateWorkflow = catchAsync(async (req: Request, res: Response) => {
  const result = await ReputationWorkflowService.updateWorkflow(
    req.params.id,
    req,
  );

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Reputation workflow updated successfully',
    data: result,
  });
});

const deleteWorkflow = catchAsync(async (req: Request, res: Response) => {
  const result = await ReputationWorkflowService.deleteWorkflow(req.params.id);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Reputation workflow deleted successfully',
    data: result,
  });
});

export const ReputationWorkflowController = {
  saveWorkflow,
  getAllWorkflows,
  getSingleWorkflow,
  updateWorkflow,
  deleteWorkflow,
};
