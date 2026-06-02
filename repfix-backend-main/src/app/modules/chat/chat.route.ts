import express from 'express';
import auth from '../../middlewares/auth';
import { ChatController } from './chat.controller';

const router = express.Router();

// All chat routes require authentication
router.post('/conversation', auth(), ChatController.createConversation);
router.get('/conversations', auth(), ChatController.getMyConversations);
router.get('/conversations/:orderId', auth(), ChatController.getMyConversationByOrderId);
router.get('/conversations/:conversationId/messages', auth(), ChatController.getMessages);
router.get('/unread-count', auth(), ChatController.getUnreadCount);

export const ChatRoutes = router;
