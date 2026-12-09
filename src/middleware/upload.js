import multer from "multer";
import path from "path";

const ALLOWED_MIME_TYPES = ["image/png", "image/jpeg", "application/pdf"];
const ALLOWED_EXTENSIONS = [".png", ".jpg", ".jpeg", ".pdf"];
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

const storage = multer.memoryStorage();

export const uploadAttachmentMiddleware = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const mimeOk = ALLOWED_MIME_TYPES.includes(file.mimetype);
    const extOk = ALLOWED_EXTENSIONS.includes(ext);
    if (!mimeOk || !extOk) {
      const err = new Error("Only PNG, JPG, and PDF files are allowed (max 5 MB)");
      err.status = 400;
      return cb(err, false);
    }
    return cb(null, true);
  }
});
