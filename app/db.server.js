import "dotenv/config";
import mongoose from "mongoose";

const MONGODB_URI = process.env.MONGODB_URI;
const MONGODB_DB_NAME = "rewardloop_shopify";

if (!global.mongoConnection) {
  global.mongoConnection = {
    promise: null,
    logged: false,
  };
}

export async function connectMongo() {
  if (!MONGODB_URI) {
    throw new Error("MONGODB_URI is missing. Add it to your .env file.");
  }

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (!global.mongoConnection.promise) {
    const mongoDbUrl = new URL(MONGODB_URI);
    const mongoDbName =
      mongoDbUrl.pathname.replace(/^\//, "") || MONGODB_DB_NAME;
    mongoDbUrl.pathname = `/${mongoDbName}`;

    global.mongoConnection.promise = mongoose.connect(mongoDbUrl.toString(), {
      bufferCommands: false,
    });
  }

  await global.mongoConnection.promise;

  if (!global.mongoConnection.logged) {
    console.log("MongoDB connected");
    global.mongoConnection.logged = true;
  }

  return mongoose.connection;
}
