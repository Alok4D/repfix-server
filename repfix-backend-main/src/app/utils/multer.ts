import multer from "multer";
import ApiError from "../errors/apiError";
import httpStatus from "http-status";
import path from "path";
import sharp from "sharp";

export const storage = multer.memoryStorage();

export const allowedMimeTypes = [
  // 🖼️ Images
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/avif",
  "image/gif",
  "image/webp",
  "image/svg+xml",

  // 📄 Documents
  "application/pdf", // PDF ✅
  "text/plain",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",

  // 📊 Excel / Spreadsheet
  "application/vnd.ms-excel", // .xls
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", // .xlsx
  "application/vnd.ms-excel.sheet.macroEnabled.12", // .xlsm
  "application/vnd.ms-excel.sheet.binary.macroEnabled.12", // .xlsb

  // 📑 CSV (IMPORTANT)
  "text/csv",
  "application/csv",
  "application/vnd.ms-excel", // sometimes CSV comes as this (browser dependent)

  // 🎥 Video
  "video/mp4",
  "video/mpeg",
  "video/quicktime",

  // 🎵 Audio
  "audio/mpeg",
  "audio/wav",
];

export const fileFilter: multer.Options["fileFilter"] = (req, file, cb) => {
  if (allowedMimeTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(
      new ApiError(
        httpStatus.BAD_REQUEST,
        `File type "${file.mimetype}" is not allowed.`
      )
    );
  }
};

export const validateFileSize = (file: Express.Multer.File) => {
  const videoMimes = ["video/mp4", "video/mpeg", "video/quicktime"];

  const maxSize = videoMimes.includes(file.mimetype)
    ? 100 * 1024 * 1024
    : 10 * 1024 * 1024;

  if (file.size > maxSize) {
    throw new ApiError(
      httpStatus.BAD_REQUEST,
      `File "${file.originalname}" exceeds ${maxSize / (1024 * 1024)}MB limit`
    );
  }
};

export const processFile = async (
  file: Express.Multer.File
): Promise<{ buffer: Buffer; mimetype: string; extension: string }> => {
  const ext = path.extname(file.originalname).toLowerCase();

  if (!file.mimetype.startsWith("image/")) {
    return {
      buffer: file.buffer,
      mimetype: file.mimetype,
      extension: ext,
    };
  }

  try {
    const sharpInstance = sharp(file.buffer);

    if (file.size < 100 * 1024) {
      return {
        buffer: file.buffer,
        mimetype: file.mimetype,
        extension: ext,
      };
    }

    let buffer: Buffer;
    let mime = file.mimetype;
    let outExt = ext;

    switch (file.mimetype) {
      case "image/jpeg":
      case "image/jpg":
        buffer = await sharpInstance
          .resize(1200, 800, { fit: "inside", withoutEnlargement: true })
          .jpeg({ quality: 80, mozjpeg: true })
          .toBuffer();
        mime = "image/jpeg";
        outExt = ".jpg";
        break;

      case "image/png":
        buffer = await sharpInstance
          .resize(1200, 800, { fit: "inside", withoutEnlargement: true })
          .png({ quality: 80, compressionLevel: 9 })
          .toBuffer();
        mime = "image/png";
        outExt = ".png";
        break;

      case "image/webp":
        buffer = await sharpInstance
          .resize(1200, 800, { fit: "inside", withoutEnlargement: true })
          .webp({ quality: 80 })
          .toBuffer();
        mime = "image/webp";
        outExt = ".webp";
        break;

      case "image/gif":
        buffer = await sharpInstance
          .resize(800, 600, { fit: "inside", withoutEnlargement: true })
          .gif()
          .toBuffer();
        mime = "image/gif";
        outExt = ".gif";
        break;

      default:
        buffer = file.buffer;
    }

    return { buffer, mimetype: mime, extension: outExt };
  } catch {
    return {
      buffer: file.buffer,
      mimetype: file.mimetype,
      extension: ext,
    };
  }
};

export const resolveFolder = (mimetype: string): string => {
  if (mimetype.startsWith("image/")) return "images";
  if (mimetype.startsWith("video/")) return "videos";
  if (mimetype.startsWith("audio/")) return "audio";
  if (mimetype === "application/pdf") return "pdf";
  return "documents";
};

export const upload = multer({
  storage,
  limits: {
    fileSize: 20 * 1024 * 1024,
    fieldSize: 20 * 1024 * 1024,
    files: 10,
    fields: 50,
    parts: 60,
  },
  fileFilter,
});

export const fileUploader = {
  upload,
  single: (fieldName: string) => upload.single(fieldName),
  array: (fieldName: string, maxCount: number) =>
    upload.array(fieldName, maxCount),
  fields: (fields: multer.Field[]) => upload.fields(fields),
};