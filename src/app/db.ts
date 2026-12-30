import mongoose from "mongoose";
import config from "./config";

let connectionPromise: Promise<typeof mongoose> | null = null;

export const isDatabaseConfigured = () => Boolean(config.database_url);

export const connectDB = async () => {
  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }

  if (!config.database_url) {
    throw new Error("DATABASE_URL is not configured");
  }

  if (!connectionPromise) {
    connectionPromise = mongoose
      .connect(config.database_url, {
        serverSelectionTimeoutMS: 10000,
      })
      .catch((error) => {
        connectionPromise = null;
        throw error;
      });
  }

  return connectionPromise;
};

export default connectDB;
