/* eslint-disable @typescript-eslint/no-explicit-any */
import { Request, Response } from "express";
import catchAsync from "../../utils/catchAsync";
import sendResponse from "../../utils/sendResponse";
import * as UserService from "./user.service";

export const createUser = catchAsync(async (req: Request, res: Response) => {
    const user = await UserService.createUser(req);
    sendResponse(res, {
        statusCode: 200,
        success: true,
        message: "user created successfully",
        data: user
    })
});

export const getAllUsers = catchAsync(async (req: Request, res: Response) => {
    const users = await UserService.getAllUsers(req.query);
    sendResponse(res, {
        statusCode: 200,
        success: true,
        message: "users retrieved successfully",
        data: users
    })
});

// New: Get current authenticated user
export const getSingleUser = catchAsync(async (req: Request & { user?: any }, res: Response) => {

    const decodedUser = req.user as any;

    const user = await UserService.getSingleUser(decodedUser.userId);


    sendResponse(res, {
        statusCode: 200,
        success: true,
        message: "Current user retrieved successfully",
        data: user
    });
});

export const getFindUserById = catchAsync(async (req: Request & { user?: any }, res: Response) => {

    const user = await UserService.findUserById(req.params.id);


    sendResponse(res, {
        statusCode: 200,
        success: true,
        message: "Current user retrieved successfully",
        data: user
    });
});

export const userUpdateProfile = catchAsync(async (req: Request & { user?: any }, res: Response) => {
    const decodedUser = req.user as any;;

    const result = await UserService.userUpdateProfile(decodedUser.userId, req)

    sendResponse(res, {
        success: true,
        statusCode: 201,
        message: "User profile updated successfully",
        data: result
    });
})

export const deleteUser = catchAsync(async (req: Request, res: Response) => {
    const user = await UserService.deleteUser(req.params.id);
    sendResponse(res, {
        statusCode: 200,
        success: true,
        message: "User deleted successfully",
        data: user
    })
});





