/* eslint-disable @typescript-eslint/no-explicit-any */
import { Router } from 'express';

import { UserRole } from '@prisma/client';
import auth from '../../middlewares/auth';
import validateRequest from '../../middlewares/validateRequest';
import { ReputationWorkflowController } from './reputationWorkflow.controller';
import { ReputationWorkflowValidation } from './reputationWorkflow.validation';

const router = Router();

router.post(
  '/',
  auth(
    UserRole.SUPER_ADMIN,
    UserRole.ADMIN,
    UserRole.MANAGER,
    UserRole.EMPLOYEE,
    UserRole.USER,
  ),
  validateRequest(
    ReputationWorkflowValidation.createReputationWorkflowValidationSchema as any,
  ),
  ReputationWorkflowController.saveWorkflow,
);
router.get(
  '/',
  auth(
    UserRole.SUPER_ADMIN,
    UserRole.ADMIN,
    UserRole.MANAGER,
    UserRole.EMPLOYEE,
    UserRole.USER,
  ),
  ReputationWorkflowController.getAllWorkflows,
);
router.get(
  '/:id',
  auth(
    UserRole.SUPER_ADMIN,
    UserRole.ADMIN,
    UserRole.MANAGER,
    UserRole.EMPLOYEE,
    UserRole.USER,
  ),
  ReputationWorkflowController.getSingleWorkflow,
);
router.patch(
  '/:id',
  auth(
    UserRole.USER,
    UserRole.SUPER_ADMIN,
    UserRole.ADMIN,
    UserRole.MANAGER,
    UserRole.EMPLOYEE,
  ),
  validateRequest(
    ReputationWorkflowValidation.updateReputationWorkflowValidationSchema as any,
  ),
  ReputationWorkflowController.updateWorkflow,
);
router.delete(
  '/:id',
  auth(
    UserRole.SUPER_ADMIN,
    UserRole.ADMIN,
    UserRole.USER,
    UserRole.MANAGER,
    UserRole.EMPLOYEE,
  ),
  ReputationWorkflowController.deleteWorkflow,
);

export const ReputationWorkflowRoutes = router;
