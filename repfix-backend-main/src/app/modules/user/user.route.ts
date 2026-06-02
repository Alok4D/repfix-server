import { UserRole } from '@prisma/client';
import express from 'express';
import auth from '../../middlewares/auth';
import validateRequest from '../../middlewares/validateRequest';
import { fileUpload } from '../../utils/fileUpload';
import * as UserController from './user.controller';
import { userValidation } from './user.validation';

const router = express.Router();

// Existing routes
router.post(
  '/',
  validateRequest(userValidation.createUserValidationSchema),
  UserController.createUser,
);

router.patch(
  '/update-profile',
  auth(
    UserRole.USER,
    UserRole.SUPER_ADMIN,
    UserRole.ADMIN,
    UserRole.MANAGER,
    UserRole.EMPLOYEE,
  ),
  fileUpload.upload.fields([
    { name: 'image', maxCount: 1 },
    { name: 'profilePicture', maxCount: 1 },
  ]),
  validateRequest(userValidation.updateUserValidationSchema),
  UserController.userUpdateProfile,
);

// Get current user (protected)
router.get(
  '/me',
  auth(
    UserRole.USER,
    UserRole.SUPER_ADMIN,
    UserRole.ADMIN,
    UserRole.MANAGER,
    UserRole.EMPLOYEE,
  ),
  UserController.getSingleUser,
);

// FIND USER BY ID (protected)
router.get(
  '/:id',
  auth(
    UserRole.SUPER_ADMIN,
    UserRole.ADMIN,
    UserRole.MANAGER,
    UserRole.EMPLOYEE,
  ),
  UserController.getFindUserById,
);

// GET ALL USERS (protected)
router.get(
  '/',
  auth(
    UserRole.SUPER_ADMIN,
    UserRole.ADMIN,
    UserRole.MANAGER,
    UserRole.EMPLOYEE,
  ),
  UserController.getAllUsers,
);

// DELETE USER BY ID (protected)
router.delete(
  '/:id',
  auth(
    UserRole.SUPER_ADMIN,
    UserRole.ADMIN,
    UserRole.MANAGER,
    UserRole.EMPLOYEE,
    UserRole.USER,
  ),
  UserController.deleteUser,
);

export const UserRoutes = router;
