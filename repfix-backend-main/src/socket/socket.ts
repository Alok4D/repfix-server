/* eslint-disable @typescript-eslint/no-explicit-any */
import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { jwtHelper } from '../app/utils/JwtHelper';
import { prisma } from '../app/prisma/prisma';

// In-memory: userId → socketId
const onlineUsers = new Map<string, string>();

interface AuthenticatedSocket extends Socket {
  data: {
    user: {
      userId: string;
      email: string;
      role: string;
    };
  };
}

let io: SocketIOServer;

export function initSocket(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: true,
      credentials: true,
    },
  });

  // ─── Auth Middleware ────────────────────────────────────────────────────────
  io.use((socket: AuthenticatedSocket, next) => {
    const token =
      socket.handshake.auth?.token ||
      socket.handshake.headers?.authorization;

    if (!token) {
      return next(new Error('Authentication token is required'));
    }

    try {
      const secret = process.env.JWT_ACCESS_SECRET as string;
      const decoded = jwtHelper.verifyToken(token, secret) as {
        userId?: string;
        id?: string;
        email: string;
        role: string;
      };
      socket.data.user = {
        ...decoded,
        userId: decoded.userId || decoded.id || '',
      };
      next();
    } catch {
      next(new Error('Invalid or expired token'));
    }
  });

  // ─── Connection Handler ─────────────────────────────────────────────────────
  io.on('connection', (socket: AuthenticatedSocket) => {
    const userId = socket.data.user.userId;
    const userRole = socket.data.user.role;
    const isAdmin = ['ADMIN', 'SUPER_ADMIN', 'MANAGER', 'EMPLOYEE'].includes(userRole);

    // Track online user
    onlineUsers.set(userId, socket.id);
    socket.broadcast.emit('user_online', { userId });

    if (isAdmin) {
      socket.join('admin_room');
    }

    console.log(`🟢 User connected: ${userId} (socket: ${socket.id})`);

    // ── Join Conversation Room ──────────────────────────────────────────────
    socket.on('join_conversation', async ({ conversationId }: { conversationId: string }) => {
      try {
        // Find conversation
        const conversation = await prisma.conversation.findUnique({
          where: { id: conversationId }
        });

        if (!conversation) {
          socket.emit('error', { message: 'Conversation not found' });
          return;
        }

        // Verify the user is a participant or an admin
        const isParticipant = conversation.participantIds.includes(userId);
        if (!isParticipant && !isAdmin) {
          socket.emit('error', { message: 'Access denied' });
          return;
        }

        socket.join(conversationId);
        socket.emit('joined_conversation', { conversationId });
      } catch (err) {
        console.error('join_conversation error:', err);
        socket.emit('error', { message: 'Failed to join conversation' });
      }
    });

    // ── Send Message ────────────────────────────────────────────────────────
    socket.on(
      'send_message',
      async ({ conversationId, content, orderId }: { conversationId?: string; content: string; orderId?: string }) => {
        try {
          if (!content?.trim()) {
            socket.emit('error', { message: 'Message content cannot be empty' });
            return;
          }

          let currentConvId = conversationId;

          // Auto-generate or find conversation if not provided
          if (!currentConvId) {
            if (!orderId) {
              socket.emit('error', { message: 'Either conversationId or orderId is required' });
              return;
            }

            // Find order
            const order = await prisma.order.findUnique({
              where: { orderId: orderId }
            });

            if (!order) {
              socket.emit('error', { message: 'Order not found' });
              return;
            }

            let existingConv = await prisma.conversation.findFirst({
              where: {
                orderId: orderId,
              },
            });

            if (!existingConv) {
              existingConv = await prisma.conversation.create({
                data: {
                  orderId: orderId,
                  participantIds: [order.userId],
                },
              });
            }
            currentConvId = existingConv.id;
          }

          // Find conversation
          const conversation = await prisma.conversation.findUnique({
            where: { id: currentConvId }
          });

          if (!conversation) {
            socket.emit('error', { message: 'Conversation not found' });
            return;
          }

          // Verify participation or Admin access
          const isParticipant = conversation.participantIds.includes(userId);
          if (!isParticipant && !isAdmin) {
            socket.emit('error', { message: 'Access denied' });
            return;
          }

          // Save message to DB
          const message = await prisma.message.create({
            data: {
              conversationId: currentConvId,
              senderId: userId,
              content: content.trim(),
            },
            include: {
              sender: {
                select: { id: true, name: true, profilePicture: true },
              },
            },
          });

          // Update lastMessage on conversation
          await prisma.conversation.update({
            where: { id: currentConvId },
            data: {
              lastMessage: content.trim(),
              lastMessageAt: new Date(),
            },
          });

          // Emit to everyone in the conversation room (including sender)
          io.to(currentConvId).emit('new_message', message);

          // Handle notifications depending on sender
          if (isAdmin) {
            const otherParticipantId = conversation.participantIds.find(
              (id) => id !== userId,
            );
            if (otherParticipantId) {
              // Create persistent notification for the user
              const notification = await prisma.notification.create({
                data: {
                  userId: otherParticipantId,
                  title: 'New Support Message',
                  message: `You received a new message from Support`,
                  type: 'CHAT',
                },
              });

              const recipientSocketId = onlineUsers.get(otherParticipantId);
              if (recipientSocketId) {
                // Emit notification
                io.to(recipientSocketId).emit('notification', notification);

                // Check if recipient is already in the room
                const recipientSocket = io.sockets.sockets.get(recipientSocketId);
                if (recipientSocket && !recipientSocket.rooms.has(currentConvId)) {
                  io.to(recipientSocketId).emit('new_message', message);
                }
              }
            }
          } else {
            // If user sent it, emit a live update to all admins
            io.to('admin_room').emit('admin_new_message', message);
          }
        } catch (err) {
          console.error('send_message error:', err);
          socket.emit('error', { message: 'Failed to send message' });
        }
      },
    );

    // ── Mark Messages as Read ───────────────────────────────────────────────
    socket.on('mark_read', async ({ conversationId }: { conversationId: string }) => {
      try {
        const conversation = await prisma.conversation.findUnique({
          where: { id: conversationId }
        });

        if (!conversation) return;

        const isParticipant = conversation.participantIds.includes(userId);
        if (!isParticipant && !isAdmin) return;

        await prisma.message.updateMany({
          where: {
            conversationId,
            isRead: false,
            senderId: { not: userId }, // only mark messages sent by the other person
          },
          data: {
            isRead: true,
            readAt: new Date(),
          },
        });

        // Notify the sender their messages have been read
        socket.to(conversationId).emit('messages_read', {
          conversationId,
          readBy: userId,
        });
      } catch (err) {
        console.error('mark_read error:', err);
      }
    });

    // ── Typing Indicators ───────────────────────────────────────────────────
    socket.on('typing', ({ conversationId }: { conversationId: string }) => {
      socket.to(conversationId).emit('typing', { conversationId, userId });
    });

    socket.on('stop_typing', ({ conversationId }: { conversationId: string }) => {
      socket.to(conversationId).emit('stop_typing', { conversationId, userId });
    });

    // ── Disconnect ──────────────────────────────────────────────────────────
    socket.on('disconnect', () => {
      onlineUsers.delete(userId);
      socket.broadcast.emit('user_offline', { userId });
      console.log(`🔴 User disconnected: ${userId}`);
    });
  });

  return io;
}

export function sendNotification(userId: string, notification: any) {
  if (io) {
    const socketId = onlineUsers.get(userId);
    if (socketId) {
      io.to(socketId).emit('notification', notification);
    }
  }
}

export { io, onlineUsers };
