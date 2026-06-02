import { Request, Response } from 'express';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import * as EmployeeService from './employee.service';

export const createEmployee = catchAsync(async (req: Request, res: Response) => {
  const employee = await EmployeeService.createEmployee(req);

  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: 'Employee created successfully',
    data: employee,
  });
});

export const getAllEmployees = catchAsync(async (req: Request, res: Response) => {
  const result = await EmployeeService.getAllEmployees(req.query);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Employees retrieved successfully',
    data: result.data,
    meta: result.meta,
  });
});

export const getSingleEmployee = catchAsync(async (req: Request, res: Response) => {
  const employee = await EmployeeService.getSingleEmployee(req.params.id);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Employee retrieved successfully',
    data: employee,
  });
});

export const updateEmployee = catchAsync(async (req: Request, res: Response) => {
  const employee = await EmployeeService.updateEmployee(req.params.id, req);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Employee updated successfully',
    data: employee,
  });
});

export const deleteEmployee = catchAsync(async (req: Request, res: Response) => {
  const result = await EmployeeService.deleteEmployee(req.params.id, req);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Employee deleted successfully',
    data: result,
  });
});
