/* eslint-disable @typescript-eslint/no-explicit-any */
import { PaymentStatus, UserRole } from '@prisma/client';
import Stripe from 'stripe';
import config from '../../config';
import ApiError from '../../errors/apiError';
import { prisma } from '../../prisma/prisma';
import { PrismaQueryBuilder } from '../../utils/QueryBuilder';
import emailSender from '../../utils/emailSender';
import { stripe } from '../../utils/stripe';
import { ActivityLogService } from '../activityLog/activityLog.service';
import { NotificationService } from '../notification/notification.service';

const createCheckoutSession = async (orderId: string, user: any) => {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
  });

  if (!order) {
    throw new ApiError(404, 'Order not found');
  }

  if (order.userId !== user.userId && user.role !== UserRole.ADMIN) {
    throw new ApiError(403, 'You are not authorized to pay for this order');
  }

  const session = await stripe.checkout.sessions.create({
    payment_method_types: ['card'],
    mode: 'payment',
    customer_email: user.email,
    line_items: [
      {
        price_data: {
          currency: 'usd',
          product_data: {
            name: order.serviceName,
            description: `Order ID: ${order.orderId}`,
          },
          unit_amount: Math.round((order.amount || 0) * 100), // convert to cents
        },
        quantity: 1,
      },
    ],
    metadata: {
      orderId: order.id,
      userId: user.userId,
    },
    success_url: `${config.stripe.frontendUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${config.stripe.frontendUrl}/payment/cancel`,
  });

  // Create or update payment record in PENDING state
  await prisma.payment.upsert({
    where: { orderId: order.id },
    update: {
      amount: order.amount || 0,
      paymentStatus: 'PENDING',
    },
    create: {
      userId: user.userId,
      orderId: order.id,
      amount: order.amount || 0,
      paymentStatus: 'PENDING',
      gateway: 'STRIPE',
    },
  });

  return session.url;
};

const handleStripeWebhooksEvent = async (event: Stripe.Event) => {
  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object as Stripe.Checkout.Session;
      const orderId = session.metadata?.orderId;
      const userId = session.metadata?.userId;
      const transactionId = session.payment_intent as string;

      if (!orderId) break;

      // Update Order and Payment status
      await prisma.$transaction([
        prisma.order.update({
          where: { id: orderId },
          data: { paymentStatus: 'PAID' },
        }),
        prisma.payment.update({
          where: { orderId },
          data: {
            paymentStatus: 'PAID',
            transactionId,
            paymentData: session as any,
          },
        }),
      ]);

      await emailSender({
        subject: 'Payment Successful 🎉',
        email: session.customer_email as string,
        html: `
        <div style="font-family: Arial, sans-serif; padding: 20px;">
          <h2 style="color: green;">✅ Payment Confirmed</h2>
          <p>Hi there,</p>
          <p>Your payment for Order #${orderId} has been successfully completed. 🎉</p>
          <p><strong>Amount:</strong> $${(session.amount_total as number) / 100} USD</p>
          <p><strong>Transaction ID:</strong> ${transactionId}</p>
          <p>Thank you for your purchase!</p>
          <br/>
          <p style="font-size: 12px; color: gray;">
            If you have any questions, feel free to contact us.
          </p>
        </div>
  `,
      });

      // Fetch order for logging and notification
      const order = await prisma.order.findUnique({ where: { id: orderId } });

      if (userId) {
        await NotificationService.createNotification({
          userId,
          title: 'Payment processed successfully',
          message: `Your payment of $${(session.amount_total as number) / 100} for order ${order?.orderId} was successful.`,
          type: 'PAYMENT',
        });

        // Notify Admins
        await NotificationService.notifyAdmins({
          title: 'New Payment Received',
          message: `A payment of $${(session.amount_total as number) / 100} has been received for order #${order?.orderId}.`,
          type: 'PAYMENT',
        });
      }

      await ActivityLogService.createLog({
        userId: undefined as any, // Performed by System
        module: 'PAYMENT',
        action: 'STATUS_CHANGE',
        message: 'Payment received via Credit Card',
        entityId: orderId,
        entityType: 'Order',
      });

      break;
    }

    default:
      console.log(`Unhandled event type: ${event.type}`);
  }

  return { received: true };
};

const getAllPayments = async (query: Record<string, any>) => {
  const searchTerm = query.searchTerm;
  const filterQuery = { ...query };
  delete filterQuery.searchTerm;

  const qb = new PrismaQueryBuilder(filterQuery).filter().sort().paginate();

  const prismaQuery = qb.build() as any;
  delete prismaQuery.select;

  if (searchTerm) {
    prismaQuery.where = {
      ...prismaQuery.where,
      OR: [
        {
          transactionId: {
            contains: searchTerm,
            mode: 'insensitive',
          },
        },
      ],
    };
  }

  const [data, total] = await Promise.all([
    prisma.payment.findMany({
      ...prismaQuery,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            profilePicture: true,
          },
        },
        order: true,
      },
    }),
    prisma.payment.count({ where: prismaQuery.where }),
  ]);

  return {
    meta: qb.getMeta(total),
    data,
  };
};

const getPaymentsByUser = async (
  userId: string,
  query: Record<string, any>,
) => {
  const searchTerm = query.searchTerm;
  const filterQuery: Record<string, any> = { ...query, userId };
  delete filterQuery.searchTerm;

  const qb = new PrismaQueryBuilder(filterQuery).filter().sort().paginate();

  const prismaQuery = qb.build() as any;
  delete prismaQuery.select;

  if (searchTerm) {
    prismaQuery.where = {
      ...prismaQuery.where,
      OR: [
        {
          transactionId: {
            contains: searchTerm,
            mode: 'insensitive',
          },
        },
      ],
    };
  }

  const [data, total, paidAmount, refundedAmount] = await Promise.all([
    prisma.payment.findMany({
      ...prismaQuery,
      include: {
        order: true,
      },
    }),
    prisma.payment.count({ where: prismaQuery.where }),
    prisma.payment.aggregate({
      _sum: {
        amount: true,
      },
      where: {
        ...prismaQuery.where,
        paymentStatus: PaymentStatus.PAID,
      },
    }),
    prisma.payment.aggregate({
      _sum: {
        refundedAmount: true,
      },
      where: {
        ...prismaQuery.where,
      },
    }),
  ]);

  return {
    meta: {
      ...qb.getMeta(total),
      totalPaidAmount: paidAmount._sum.amount || 0,
      totalRefundedAmount: refundedAmount._sum.refundedAmount || 0,
    },
    data,
  };
};

const getSinglePayment = async (paymentId: string) => {
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: {
      user: {
        select: { id: true, name: true, email: true, profilePicture: true },
      },
      order: true,
    },
  });

  if (!payment) {
    throw new ApiError(404, 'Payment not found');
  }

  return payment;
};

const refundPayment = async (
  paymentId: string,
  amount?: number,
) => {
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: { user: true, order: true },
  });

  if (!payment) {
    throw new ApiError(404, 'Payment not found');
  }

  if (payment.paymentStatus !== 'PAID') {
    throw new ApiError(400, 'Only completed (PAID) payments can be refunded');
  }

  if (!payment.transactionId) {
    throw new ApiError(400, 'No Stripe transaction ID found for this payment');
  }

  const alreadyRefunded = payment.refundedAmount ?? 0;
  const refundableBalance = payment.amount - alreadyRefunded;

  if (refundableBalance <= 0) {
    throw new ApiError(400, 'This payment has already been fully refunded');
  }

  // Determine refund amount: partial or full
  const refundAmountDollars = amount
    ? Math.min(amount, refundableBalance)
    : refundableBalance;

  if (refundAmountDollars <= 0) {
    throw new ApiError(400, 'Refund amount must be greater than 0');
  }

  // Call Stripe Refund API
  const stripeRefund = await stripe.refunds.create({
    payment_intent: payment.transactionId,
    amount: Math.round(refundAmountDollars * 100), // convert to cents
  });

  const newRefundedTotal = alreadyRefunded + refundAmountDollars;
  const isFullyRefunded = newRefundedTotal >= payment.amount;

  // Update payment record in DB
  const updatedPayment = await prisma.payment.update({
    where: { id: paymentId },
    data: {
      refundedAmount: newRefundedTotal,
      refundId: stripeRefund.id,
      refundStatus: isFullyRefunded ? 'full' : 'partial',
      paymentStatus: isFullyRefunded ? 'REFUNDED' : 'PAID',
    },
  });

  // Update order status if fully refunded
  if (isFullyRefunded) {
    await prisma.order.update({
      where: { id: payment.orderId },
      data: { paymentStatus: 'REFUNDED' },
    });
  }

  // Send refund email to user
  await emailSender({
    subject: 'Refund Initiated 💸',
    email: payment.user.email,
    html: `
      <div style="font-family: Arial, sans-serif; padding: 20px;">
        <h2 style="color: #e67e22;">💸 Refund Processed</h2>
        <p>Hi ${payment.user.name},</p>
        <p>A refund of <strong>$${refundAmountDollars.toFixed(2)} USD</strong> has been initiated for your order <strong>#${payment.order.orderId}</strong>.</p>
        <p><strong>Refund ID:</strong> ${stripeRefund.id}</p>
        <p><strong>Refund Type:</strong> ${isFullyRefunded ? 'Full Refund' : 'Partial Refund'}</p>
        <p>The amount should reflect in your account within 5–10 business days depending on your bank.</p>
        <br/>
        <p style="font-size: 12px; color: gray;">
          If you have any questions, feel free to contact our support team.
        </p>
      </div>
    `,
  });

  // Send notification to user
  await NotificationService.createNotification({
    userId: payment.userId,
    title: 'Refund Processed',
    message: `A refund of $${refundAmountDollars.toFixed(2)} has been initiated for order #${payment.order.orderId}.`,
    type: 'PAYMENT',
  });

  // Activity log
  await ActivityLogService.createLog({
    userId: undefined as any,
    module: 'PAYMENT',
    action: 'STATUS_CHANGE',
    message: `Admin initiated a ${isFullyRefunded ? 'full' : 'partial'} refund of $${refundAmountDollars.toFixed(2)} for payment ${paymentId}`,
    entityId: paymentId,
    entityType: 'Payment',
  });

  return {
    payment: updatedPayment,
    refund: stripeRefund,
    refundedAmount: refundAmountDollars,
    refundableBalance: refundableBalance - refundAmountDollars,
    isFullyRefunded,
  };
};

export const PaymentService = {
  createCheckoutSession,
  handleStripeWebhooksEvent,
  getAllPayments,
  getPaymentsByUser,
  getSinglePayment,
  refundPayment,
};
