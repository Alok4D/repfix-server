/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable no-empty */
/* eslint-disable @typescript-eslint/no-unused-vars */
import { UserRole } from '@prisma/client';
import { Request } from 'express';
import { prisma } from '../../prisma/prisma';
import { NotificationService } from '../notification/notification.service';

const saveWorkflow = async (data: any, userId: string) => {
  const finalReportString =
    typeof data.final_report === 'string'
      ? data.final_report
      : JSON.stringify(data.final_report);

  let reviewPayloadJson = data.review_payload ?? null;
  if (typeof reviewPayloadJson === 'string') {
    try {
      reviewPayloadJson = JSON.parse(reviewPayloadJson);
    } catch (e) {}
  }

  let availablePlatformsJson = data.available_platforms ?? null;
  if (typeof availablePlatformsJson === 'string') {
    try {
      availablePlatformsJson = JSON.parse(availablePlatformsJson);
    } catch (e) {}
  }

  const result = await prisma.reputationWorkflow.create({
    data: {
      threadId: data.thread_id,
      userQuery: data.user_query,
      step: data.step,
      conversationStage: data.conversation_stage,
      nextQuestion: data.next_question ?? null,
      isWaitingForUser: data.is_waiting_for_user || false,
      isComplete: data.is_complete || false,
      reviewPayload: reviewPayloadJson,
      availablePlatforms: availablePlatformsJson,
      finalReport: finalReportString,
      userId: userId,
    },
  });

  if (result.isComplete && userId) {
    await NotificationService.createNotification({
      userId,
      title: 'Reputation scan completed',
      message: `Reputation scan for "${result.userQuery}" has been completed.`,
      type: 'REPUTATION',
    });
  }

  return result;
};

const getAllWorkflows = async (user: any) => {
  const where: any = {};
  if (user.role !== UserRole.ADMIN) {
    where.userId = user.userId;
  }

  return await prisma.reputationWorkflow.findMany({
    where,
    include: {
      user: true,
    },
    orderBy: { createdAt: 'desc' },
  });
};

const getSingleWorkflow = async (id: string) => {
  return await prisma.reputationWorkflow.findUnique({
    where: { id },
    include: {
      user: true,
    },
  });
};

const updateWorkflow = async (id: string, req: Request) => {
  const data = req.body;

  const oldWorkflow = await prisma.reputationWorkflow.findUnique({ where: { id } });

  // We handle potential JSON parsing just like in saveWorkflow if needed,
  // but usually updates might be partial.
  const updateData: any = {};

  const fields = [
    'step',
    'conversationStage',
    'nextQuestion',
    'isWaitingForUser',
    'isComplete',
    'reviewPayload',
    'availablePlatforms',
    'finalReport',
  ];

  fields.forEach((field) => {
    if (data[field] !== undefined) {
      updateData[field] = data[field];
    }
  });

  // Also handle the snake_case ones if they come from AI update
  if (data.thread_id) updateData.threadId = data.thread_id;
  if (data.user_query) updateData.userQuery = data.user_query;
  if (data.conversation_stage)
    updateData.conversationStage = data.conversation_stage;
  if (data.is_complete !== undefined) updateData.isComplete = data.is_complete;

  const result = await prisma.reputationWorkflow.update({
    where: { id },
    data: updateData,
  });

  if (result.isComplete && !oldWorkflow?.isComplete && result.userId) {
    await NotificationService.createNotification({
      userId: result.userId,
      title: 'Reputation scan completed',
      message: `Reputation scan for "${result.userQuery}" has been completed.`,
      type: 'REPUTATION',
    });
  }

  return result;
};

const deleteWorkflow = async (id: string) => {
  return await prisma.reputationWorkflow.delete({
    where: { id },
  });
};

export const ReputationWorkflowService = {
  saveWorkflow,
  getAllWorkflows,
  getSingleWorkflow,
  updateWorkflow,
  deleteWorkflow,
};
