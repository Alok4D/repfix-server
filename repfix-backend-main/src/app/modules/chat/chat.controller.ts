import { Request, Response } from 'express';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { ChatService } from './chat.service';

type AuthenticatedRequest = Request & {
  user?: {
    userId?: string;
    id?: string;
    role?: string;
  };
};

// POST /chats/conversation
// Body: { receiverId: string }
const createConversation = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const { receiverId } = req.body;
  const currentUserId = (req.user?.userId || req.user?.id) as string;

  const result = await ChatService.createConversation(currentUserId, receiverId);

  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: 'Conversation created successfully',
    data: result,
  });
});

// GET /chats/conversations
const getMyConversations = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const currentUserId = (req.user?.userId || req.user?.id) as string;
  const role = req.user?.role as string;

  const result = await ChatService.getMyConversations(currentUserId, role);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Conversations retrieved successfully',
    data: result,
  });
});

// GET /chats/conversations/:orderId
const getMyConversationByOrderId = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const currentUserId = (req.user?.userId || req.user?.id) as string;
  const role = req.user?.role as string;
  const { orderId } = req.params;

  const conversation = await ChatService.getMyConversationByOrderId(currentUserId, role, orderId);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Conversation retrieved successfully',
    data: conversation,
  });
});

// GET /chats/conversations/:conversationId/messages
const getMessages = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const { conversationId } = req.params;
  const currentUserId = (req.user?.userId || req.user?.id) as string;
  const role = req.user?.role as string;

  const result = await ChatService.getMessages(conversationId, currentUserId, role, req.query);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Messages retrieved successfully',
    meta: result.meta,
    data: result.data,
  });
});

// GET /chats/unread-count
const getUnreadCount = catchAsync(async (req: AuthenticatedRequest, res: Response) => {
  const currentUserId = (req.user?.userId || req.user?.id) as string;

  const result = await ChatService.getUnreadCount(currentUserId);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Unread count retrieved successfully',
    data: result,
  });
});

export const ChatController = {
  createConversation,
  getMyConversations,
  getMyConversationByOrderId,
  getMessages,
  getUnreadCount,
};
