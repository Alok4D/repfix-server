import { prisma } from '../../prisma/prisma';

// ─── Create Conversation ─────────────────────────────────────────────────────
const createConversation = async (userAId: string, userBId: string) => {
  if (userAId === userBId) {
    throw new Error('You cannot start a conversation with yourself');
  }

  // Fetch users to validate their roles
  const users = await prisma.user.findMany({
    where: {
      id: { in: [userAId, userBId] },
    },
    select: { id: true, role: true },
  });

  if (users.length !== 2) {
    throw new Error('One or both users not found');
  }

  const adminRoles = ['SUPER_ADMIN', 'ADMIN', 'EMPLOYEE', 'MANAGER'];
  const hasAdminSideUser = users.some((u) => adminRoles.includes(u.role));

  if (!hasAdminSideUser) {
    throw new Error('Regular users cannot chat with each other. At least one participant must be an admin/staff member.');
  }

  // Prevent duplicate conversation between the same two users
  const existing = await prisma.conversation.findFirst({
    where: {
      participantIds: { hasEvery: [userAId, userBId] },
    },
  });

  if (existing) {
    throw new Error('A conversation between these users already exists');
  }

  return await prisma.conversation.create({
    data: {
      participantIds: [userAId, userBId],
    },
  });
};

// ─── Get My Conversations (Inbox) ────────────────────────────────────────────
const getMyConversations = async (userId: string, role: string) => {
  const isAdmin = ['SUPER_ADMIN', 'ADMIN', 'EMPLOYEE', 'MANAGER'].includes(role);
  
  const whereClause = isAdmin ? {} : { participantIds: { has: userId } };

  const conversations = await prisma.conversation.findMany({
    where: whereClause,
    orderBy: [{ lastMessageAt: 'desc' }, { createdAt: 'desc' }],
    include: {
      order: true,
      messages: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        include: {
          sender: { select: { id: true, name: true, profilePicture: true } },
        },
      },
    },
  });

  // Fetch the other participant's info for each conversation
  const enriched = await Promise.all(
    conversations.map(async (conv) => {
      const otherParticipantId = conv.participantIds.find((id) => id !== userId);
      let otherParticipant = null;

      if (otherParticipantId) {
        otherParticipant = await prisma.user.findUnique({
          where: { id: otherParticipantId },
          select: { id: true, name: true, profilePicture: true, email: true },
        });
      }

      // Count unread messages in this conversation for current user
      const unreadCount = await prisma.message.count({
        where: {
          conversationId: conv.id,
          isRead: false,
          senderId: { not: userId },
        },
      });

      return {
        ...conv,
        otherParticipant,
        unreadCount,
      };
    }),
  );

  return enriched;
};

// ─── Get Conversation By Order ID ─────────────────────────────────────────────
const getMyConversationByOrderId = async (userId: string, role: string, orderId: string) => {
  const isAdmin = ['SUPER_ADMIN', 'ADMIN', 'EMPLOYEE', 'MANAGER'].includes(role);

  const conversation = await prisma.conversation.findUnique({
    where: { orderId },
    include: {
      order: true,
      messages: {
        orderBy: { createdAt: 'asc' }, // Get all messages chronologically
        include: {
          sender: { select: { id: true, name: true, profilePicture: true } },
        },
      },
    },
  });

  if (!conversation) {
    return null;
  }

  // Check access if not admin
  if (!isAdmin && !conversation.participantIds.includes(userId)) {
    return null; // Or throw error, but null is safer for "not found"
  }

  const otherParticipantId = conversation.participantIds.find((id) => id !== userId);
  let otherParticipant = null;

  if (otherParticipantId) {
    otherParticipant = await prisma.user.findUnique({
      where: { id: otherParticipantId },
      select: { id: true, name: true, profilePicture: true, email: true },
    });
  }

  const unreadCount = await prisma.message.count({
    where: {
      conversationId: conversation.id,
      isRead: false,
      senderId: { not: userId },
    },
  });

  return {
    ...conversation,
    otherParticipant,
    unreadCount,
  };
};

// ─── Get Paginated Messages ───────────────────────────────────────────────────
const getMessages = async (
  conversationId: string,
  userId: string,
  role: string,
  query: Record<string, unknown>,
) => {
  const isAdmin = ['SUPER_ADMIN', 'ADMIN', 'EMPLOYEE', 'MANAGER'].includes(role);

  // Verify the user is a participant or admin
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId }
  });

  if (!conversation) {
    throw new Error('Conversation not found');
  }

  const isParticipant = conversation.participantIds.includes(userId);
  if (!isParticipant && !isAdmin) {
    throw new Error('Access denied');
  }

  const page = Number(query.page) || 1;
  const limit = Number(query.limit) || 20;
  const skip = (page - 1) * limit;

  const [messages, total] = await Promise.all([
    prisma.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
      include: {
        sender: { select: { id: true, name: true, profilePicture: true } },
      },
    }),
    prisma.message.count({ where: { conversationId } }),
  ]);

  return {
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
    data: messages.reverse(), // Return oldest-first for display
  };
};

// ─── Mark Messages as Read ────────────────────────────────────────────────────
const markMessagesAsRead = async (conversationId: string, userId: string) => {
  return await prisma.message.updateMany({
    where: {
      conversationId,
      isRead: false,
      senderId: { not: userId },
    },
    data: {
      isRead: true,
      readAt: new Date(),
    },
  });
};

// ─── Get Total Unread Count ───────────────────────────────────────────────────
const getUnreadCount = async (userId: string) => {
  // Find all conversations user participates in
  const conversations = await prisma.conversation.findMany({
    where: { participantIds: { has: userId } },
    select: { id: true },
  });

  const conversationIds = conversations.map((c) => c.id);

  const count = await prisma.message.count({
    where: {
      conversationId: { in: conversationIds },
      isRead: false,
      senderId: { not: userId },
    },
  });

  return { unreadCount: count };
};

export const ChatService = {
  createConversation,
  getMyConversations,
  getMyConversationByOrderId,
  getMessages,
  markMessagesAsRead,
  getUnreadCount,
};
