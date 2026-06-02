/* eslint-disable @typescript-eslint/no-explicit-any */
import { Request } from 'express';
import ApiError from '../../errors/apiError';
import { prisma } from '../../prisma/prisma';
import { fileUpload } from '../../utils/fileUpload';

const createBlog = async (req: Request, userId: string) => {
  const payload = await buildBlogPayload(req);

  if (!payload.title || !payload.content) {
    throw new ApiError(400, 'title and content are required');
  }

  return prisma.blog.create({
    data: {
      title: payload.title,
      content: payload.content,
      image: payload.image,
      isPublished: payload.isPublished ?? true,
      authorId: userId,
      tags: payload.tags ?? [],
    },
    include: blogInclude,
  });
};

const getAllBlogs = async (query: Record<string, any>) => {
  const page = Number(query.page) || 1;
  const limit = Number(query.limit) || 10;
  const skip = (page - 1) * limit;
  const sortBy = query.sortBy || 'createdAt';
  const sortOrder = query.sortOrder === 'asc' ? 'asc' : 'desc';
  const where: any = {};

  if (query.searchTerm) {
    where.OR = ['title', 'content'].map((field) => ({
      [field]: {
        contains: query.searchTerm,
        mode: 'insensitive',
      },
    }));
  }

  if (query.isPublished !== undefined) {
    where.isPublished = parseBoolean(query.isPublished);
  }

  const [data, total] = await Promise.all([
    prisma.blog.findMany({
      where,
      include: blogInclude,
      orderBy: { [sortBy]: sortOrder },
      skip,
      take: limit,
    }),
    prisma.blog.count({ where }),
  ]);

  return {
    meta: {
      page,
      limit,
      total,
      totalPage: Math.ceil(total / limit),
    },
    data,
  };
};

const getSingleBlog = async (id: string) => {
  const blog = await prisma.blog.findUnique({
    where: { id },
    include: blogInclude,
  });

  if (!blog) {
    throw new ApiError(404, 'Blog not found');
  }

  return blog;
};

const updateBlog = async (id: string, req: Request) => {
  await getSingleBlog(id);

  const payload = await buildBlogPayload(req);
  const updateData: any = {};

  if (payload.title !== undefined) {
    updateData.title = payload.title;
  }

  if (payload.content !== undefined) {
    updateData.content = payload.content;
  }

  if (payload.image !== undefined) {
    updateData.image = payload.image;
  }

  if (payload.isPublished !== undefined) {
    updateData.isPublished = payload.isPublished;
  }

  if (payload.tags !== undefined) {
    updateData.tags = payload.tags;
  }

  return prisma.blog.update({
    where: { id },
    data: updateData,
    include: blogInclude,
  });
};

const deleteBlog = async (id: string) => {
  await getSingleBlog(id);

  return prisma.blog.delete({
    where: { id },
    include: blogInclude,
  });
};

const blogInclude = {
  author: {
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      status: true,
      Phone: true,
      profilePicture: true,
      createdAt: true,
    },
  },
};

const buildBlogPayload = async (req: Request) => {
  const body = req.body;
  const payload: any = {
    title: body.title,
    content: body.content,
  };

  if (body.isPublished !== undefined) {
    payload.isPublished = parseBoolean(body.isPublished);
  }

  if (body.tags !== undefined) {
    payload.tags = parseTags(body.tags);
  }

  if (req.file) {
    const uploadedImage = await fileUpload.uploadToCloudinary(req.file);
    const secureUrl = (uploadedImage as any)?.secure_url;

    if (!secureUrl) {
      throw new ApiError(500, 'Image upload failed');
    }

    payload.image = secureUrl;
  } else if (body.image !== undefined) {
    payload.image = body.image || null;
  }

  return payload;
};

const parseTags = (tags: unknown): string[] => {
  if (Array.isArray(tags)) {
    return tags.map(String).filter(Boolean);
  }

  if (typeof tags !== 'string') {
    return [];
  }

  try {
    const parsedTags = JSON.parse(tags);

    if (Array.isArray(parsedTags)) {
      return parsedTags.map(String).filter(Boolean);
    }
  } catch {
    // comma separated tags are supported for normal form-data submissions
  }

  return tags
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);
};

const parseBoolean = (value: unknown): boolean => {
  if (typeof value === 'boolean') {
    return value;
  }

  return value === 'true' || value === '1';
};

export const BlogService = {
  createBlog,
  getAllBlogs,
  getSingleBlog,
  updateBlog,
  deleteBlog,
};
