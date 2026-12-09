import mongoose from "mongoose";
import env from "./env.js";
import logger from "../utils/logger.js";

export async function connectDB() {
  try {
    await mongoose.connect(env.mongoUri);
    logger.info("Connected to MongoDB", {
      action: "db_connect",
      endpoint: "startup"
    });
  } catch (err) {
    logger.error(`MongoDB connection failed: ${err.message}`, {
      action: "db_connect_error",
      endpoint: "startup"
    });
    throw err;
  }
}
