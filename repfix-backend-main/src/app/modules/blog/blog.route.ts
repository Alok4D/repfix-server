import { UserRole } from '@prisma/client';
import { Router } from 'express';
import auth from '../../middlewares/auth';
import validateRequest from '../../middlewares/validateRequest';
import { fileUpload } from '../../utils/fileUpload';
import { BlogController } from './blog.controller';
import { blogValidation } from './blog.validation';

const router = Router();

router.post(
  '/',
  auth(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.MANAGER, UserRole.EMPLOYEE),
  fileUpload.upload.single('image'),
  validateRequest(blogValidation.createBlogValidationSchema),
  BlogController.createBlog,
);
router.get('/', BlogController.getAllBlogs);
router.get('/:id', BlogController.getSingleBlog);
router.patch(
  '/:id',
  auth(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.MANAGER, UserRole.EMPLOYEE),
  fileUpload.upload.single('image'),
  validateRequest(blogValidation.updateBlogValidationSchema),
  BlogController.updateBlog,
);
router.delete('/:id', auth(UserRole.SUPER_ADMIN, UserRole.ADMIN), BlogController.deleteBlog);

export default router;
