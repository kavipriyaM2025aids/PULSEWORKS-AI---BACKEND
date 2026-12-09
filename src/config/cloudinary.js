import { v2 as cloudinary } from "cloudinary";
import env from "./env.js";

export function isCloudinaryConfigured() {
  return Boolean(
    env.cloudinary.cloudName &&
    env.cloudinary.apiKey &&
    env.cloudinary.apiSecret
  );
}

if (isCloudinaryConfigured()) {
  cloudinary.config({
    cloud_name: env.cloudinary.cloudName,
    api_key: env.cloudinary.apiKey,
    api_secret: env.cloudinary.apiSecret
  });
}

/**
 * Uploads an in-memory file buffer to Cloudinary and returns the secure HTTPS URL.
 */
export function uploadBufferToCloudinary(buffer, originalname, mimetype) {
  return new Promise((resolve, reject) => {
    const resourceType = mimetype === "application/pdf" ? "raw" : "image";
    const safeName = originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: "pulseworks-ai/attachments",
        resource_type: resourceType,
        public_id: `${Date.now()}-${safeName}`
      },
      (error, result) => {
        if (error) return reject(error);
        return resolve(result);
      }
    );
    stream.end(buffer);
  });
}

export default cloudinary;
