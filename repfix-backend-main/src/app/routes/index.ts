import { Router } from "express";
import { ActivityLogRoutes } from "../modules/activityLog/activityLog.route";
import { AdminOverviewRoutes } from "../modules/adminOverview/adminOverview.route";
import { AuthRoutes } from "../modules/auth/auth.route";
import BlogRoutes from "../modules/blog/blog.route";
import { ChatRoutes } from "../modules/chat/chat.route";
import { EmployeeRoutes } from "../modules/employee/employee.route";
import { NotificationRoutes } from "../modules/notification/notification.route";
import { OrderRoutes } from "../modules/order/order.route";
import { PaymentRoutes } from "../modules/payment/payment.route";
import { ReputationWorkflowRoutes } from "../modules/reputationWorkflow/reputationWorkflow.route";
import { UserRoutes } from "../modules/user/user.route";
import { DashboardRoutes } from "../modules/dashboard/dashboard.route";
import ReviewRoutes from "../modules/review/review.route";
import { ContactRoutes } from "../modules/contact/contact.route";

const router = Router();


const moduleRoutes = [
  {
    path: '/users',
    route: UserRoutes,
  },
  {
    path: '/auth',
    route: AuthRoutes,
  },
  {
    path: '/blogs',
    route: BlogRoutes,
  },
  {
    path: '/reputation-workflow',
    route: ReputationWorkflowRoutes,
  },
  {
    path: '/orders',
    route: OrderRoutes,
  },
  {
    path: '/payments',
    route: PaymentRoutes,
  },
  {
    path: "/admin-overview",
    route: AdminOverviewRoutes,
  },
  {
    path: "/activity-logs",
    route: ActivityLogRoutes,
  },
  {
    path: "/employees",
    route: EmployeeRoutes,
  },
  {
    path: "/chats",
    route: ChatRoutes,
  },
  {
    path: "/notifications",
    route: NotificationRoutes,
  },
  {
    path: "/dashboard",
    route: DashboardRoutes,
  },
  {
    path: "/reviews",
    route: ReviewRoutes,
  },
  {
    path: "/contacts",
    route: ContactRoutes,
  },
];

moduleRoutes.forEach((route) => router.use(route.path, route.route));

export default router;

