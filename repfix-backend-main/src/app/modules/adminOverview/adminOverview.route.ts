import { Router } from "express";
import { AdminOverviewController } from "./adminOverview.controller";
import auth from "../../middlewares/auth";
import { UserRole } from "@prisma/client";

const router = Router();

router.get(
  "/overview",
  auth(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.MANAGER, UserRole.EMPLOYEE),
  AdminOverviewController.adminOverviewAnalytics
);

router.get(
  "/service-performance",
  auth(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.MANAGER, UserRole.EMPLOYEE),
  AdminOverviewController.getServicePerformance
);

router.get(
  "/recent-activity",
  auth(UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.MANAGER, UserRole.EMPLOYEE),
  AdminOverviewController.getRecentActivity
);

export const AdminOverviewRoutes = router;