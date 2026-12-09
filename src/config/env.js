import dotenv from "dotenv";

dotenv.config();

const isRender = process.env.RENDER === "true";
const isProduction = process.env.NODE_ENV === "production" || isRender;
const nodeEnv = isProduction ? "production" : process.env.NODE_ENV || "development";
const configuredMongoUri = process.env.MONGO_URI?.trim();
const configuredJwtSecret = process.env.JWT_SECRET?.trim();

if (isProduction && !configuredMongoUri) {
  throw new Error("MONGO_URI is required in production. Set it in your hosting provider's environment variables.");
}

if (
  isProduction &&
  /^mongodb(?:\+srv)?:\/\/(?:localhost|127\.0\.0\.1)(?=[:/]|$)/i.test(configuredMongoUri || "")
) {
  throw new Error("MONGO_URI must point to a hosted MongoDB instance in production, not localhost.");
}

if (isProduction && !configuredJwtSecret) {
  throw new Error("JWT_SECRET is required in production. Set it in your hosting provider's environment variables.");
}

const clientUrl = process.env.CLIENT_URL || "http://localhost:5174";
const extraOrigins = (process.env.CORS_ORIGINS || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const devOrigins =
  nodeEnv !== "production"
    ? ["http://localhost:5173", "http://localhost:5174", "http://127.0.0.1:5173", "http://127.0.0.1:5174"]
    : [];

const allowedOrigins = [...new Set([clientUrl, ...extraOrigins, ...devOrigins])];

const env = {
  port: Number(process.env.PORT) || 5000,
  mongoUri: configuredMongoUri || "mongodb://127.0.0.1:27017/pulseworks_ai",
  jwtSecret: configuredJwtSecret || "pulseworks_dev_fallback_secret_change_me",
  clientUrl,
  allowedOrigins,
  nodeEnv,
  geminiApiKey: process.env.GEMINI_API_KEY || "",
  geminiModel: process.env.GEMINI_MODEL || "gemini-2.5-flash",
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || "",
    apiKey: process.env.CLOUDINARY_API_KEY || "",
    apiSecret: process.env.CLOUDINARY_API_SECRET || ""
  }
};

export default env;
