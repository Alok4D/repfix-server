/* eslint-disable @typescript-eslint/no-explicit-any */
import { Request, Response } from 'express';
import config from '../../config';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { stripe } from '../../utils/stripe';
import { PaymentService } from './payment.service';

const createCheckoutSession = catchAsync(
  async (req: Request, res: Response) => {
    const { orderId } = req.body;
    const user = (req as any).user;

    const result = await PaymentService.createCheckoutSession(orderId, user);

    sendResponse(res, {
      statusCode: 200,
      success: true,
      message: 'Checkout session created successfully',
      data: result,
    });
  },
);

const getAllPayments = catchAsync(async (req: Request, res: Response) => {
  const result = await PaymentService.getAllPayments(req.query);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Payments retrieved successfully',
    meta: result.meta,
    data: result.data,
  });
});

const getPaymentsByUser = catchAsync(async (req: Request, res: Response) => {
  const user = (req as any).user;
  const result = await PaymentService.getPaymentsByUser(user.userId, req.query);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'User payments retrieved successfully',
    meta: result.meta,
    data: result.data,
  });
});

const handleStripeWebhooksEvent = catchAsync(
  async (req: Request, res: Response) => {
    const sig = req.headers['stripe-signature'] as string;
    const webSecret = config.stripe.stripeWebHookSecret;

    let event;
    try {
      event = stripe.webhooks.constructEvent(
        req.body,
        sig,
        webSecret as string,
      );
    } catch (err: any) {
      console.log('❌ Webhook signature verification failed:', err.message);
      return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    const result = await PaymentService.handleStripeWebhooksEvent(event);

    sendResponse(res, {
      statusCode: 200,
      success: true,
      message: 'Webhook handled successfully',
      data: result,
    });
  },
);

const getSinglePayment = catchAsync(async (req: Request, res: Response) => {
  const { paymentId } = req.params;
  const result = await PaymentService.getSinglePayment(paymentId);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Payment retrieved successfully',
    data: result,
  });
});

const refundPayment = catchAsync(async (req: Request, res: Response) => {
  const { paymentId } = req.params;
  const { amount } = req.body; // optional: undefined = full refund, number = partial

  const result = await PaymentService.refundPayment(paymentId, amount);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: result.isFullyRefunded
      ? 'Full refund processed successfully'
      : `Partial refund of $${result.refundedAmount.toFixed(2)} processed successfully`,
    data: result,
  });
});

export const PaymentController = {
  createCheckoutSession,
  getAllPayments,
  getPaymentsByUser,
  getSinglePayment,
  refundPayment,
  handleStripeWebhooksEvent,
};
