import mongoose from "mongoose";
import { ENV } from "./env";

const globalForMongoose = globalThis as typeof globalThis & {
  mongooseConnection?: Promise<typeof mongoose>;
};

export const connectDB = async () => {
  if (mongoose.connection.readyState === 1) return mongoose;
  if (!globalForMongoose.mongooseConnection) {
    globalForMongoose.mongooseConnection = mongoose.connect(ENV.MONGO_URI);
  }
  return globalForMongoose.mongooseConnection;
};