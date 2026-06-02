import multer from "multer";
import { v2 as cloudinary } from "cloudinary";
import { Readable } from "stream";
import config from "../config";

const storage = multer.memoryStorage()

const upload = multer({ storage: storage })

const uploadToCloudinary = async (file: Express.Multer.File) => {

    // Configuration
    cloudinary.config({
        cloud_name: config.cloudinary.cloud_name,
        api_key: config.cloudinary.api_key,
        api_secret: config.cloudinary.api_secret,
    });

    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const publicId = `${file.fieldname}-${uniqueSuffix}`;

    return new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
            { public_id: publicId },
            (error, result) => {
                if (error) {
                    reject(error);
                    return;
                }

                resolve(result);
            }
        );

        Readable.from(file.buffer).pipe(uploadStream);
    });
}



export const fileUpload = {
    upload,
    uploadToCloudinary

}
