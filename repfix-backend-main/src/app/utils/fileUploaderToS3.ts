// ─── fileUploader.ts ──────────────────────────────────────────────────────────

import path from "path";
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { v4 as uuidv4 } from "uuid";
import ApiError from "../errors/apiError";
import httpStatus from "http-status";
import dotenv from "dotenv";
import config from "../config/index";
import { validateFileSize, processFile, resolveFolder } from "./multer";

dotenv.config({ path: path.join(process.cwd(), ".env") });

// ─── S3 CLIENT SETUP ──────────────────────────────────────────────────────────

const s3Client = new S3Client({
  region: config.aws.s3.region as string,
  credentials: {
    accessKeyId: config.aws.account.access_key as string,
    secretAccessKey: config.aws.account.secret_key as string,
  },
});

const BUCKET_NAME = config.aws.s3.bucket_name as string;
const AWS_REGION = config.aws.s3.region as string;

// ─── TYPES ────────────────────────────────────────────────────────────────────

export interface S3UploadResult {
  url: string;
  key: string;
  originalName: string;
  mimeType: string;
  size: number;
}


export const uploadToS3 = async (
  file: Express.Multer.File,
  folder?: string
): Promise<S3UploadResult> => {
  validateFileSize(file);

  const processed = await processFile(file);

  const resolvedFolder = folder ?? resolveFolder(file.mimetype);

  const key = `${resolvedFolder}/${uuidv4()}${processed.extension}`;

  await s3Client.send(
    new PutObjectCommand({
      Bucket: BUCKET_NAME,
      Key: key,
      Body: processed.buffer,
      ContentType: processed.mimetype,
      CacheControl: "public, max-age=31536000",
      ACL: "public-read",
    })
  );

  return {
    url: `https://${BUCKET_NAME}.s3.${AWS_REGION}.amazonaws.com/${key}`,
    key,
    originalName: file.originalname,
    mimeType: processed.mimetype,
    size: processed.buffer.length,
  };
};

// ─── MULTIPLE UPLOAD (CONCURRENT SAFE) ────────────────────────────────────────

export const uploadManyToS3 = async (
  files: Express.Multer.File[],
  folder?: string
): Promise<S3UploadResult[]> => {
  if (!files?.length) {
    throw new ApiError(httpStatus.BAD_REQUEST, "No files provided.");
  }

  const MAX_CONCURRENT = 3;
  const results: S3UploadResult[] = [];

  try {
    for (let i = 0; i < files.length; i += MAX_CONCURRENT) {
      const batch = files.slice(i, i + MAX_CONCURRENT);

      const batchResults = await Promise.all(
        batch.map((file) => uploadToS3(file, folder))
      );

      results.push(...batchResults);
    }

    return results;
  } catch (error) {
    await cleanupUploadedFiles(results);
    throw error;
  }
};

// ─── DELETE FROM S3 ───────────────────────────────────────────────────────────

export const deleteFromS3 = async (key: string): Promise<void> => {
  const command = new DeleteObjectCommand({
    Bucket: BUCKET_NAME,
    Key: key,
  });

  await s3Client.send(command);
};

// ─── CLEANUP FAILED UPLOADS ───────────────────────────────────────────────────

const cleanupUploadedFiles = async (uploads: S3UploadResult[]) => {
  if (!uploads.length) return;

  await Promise.allSettled(
    uploads.map((u) => deleteFromS3(u.key).catch(() => null))
  );
};

// ─── REPLACE FILE ─────────────────────────────────────────────────────────────

export const replaceInS3 = async (
  newFile: Express.Multer.File,
  oldKey?: string | null,
  folder?: string
): Promise<S3UploadResult> => {
  const uploaded = await uploadToS3(newFile, folder);

  if (oldKey) {
    try {
      await deleteFromS3(oldKey);
    } catch {
      console.error(`Failed to delete old S3 file: ${oldKey}`);
    }
  }

  return uploaded;
};

// ─── EXPORT MULTER ────────────────────────────────────────────────────────────

