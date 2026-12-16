import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { connectDB, disconnectDB } from "@/lib/db/connect";

let mongod: MongoMemoryServer | null = null;

export async function startTestDB(): Promise<void> {
  mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri("aimers-test");
  await connectDB();
}

export async function stopTestDB(): Promise<void> {
  await disconnectDB();
  await mongod?.stop();
  mongod = null;
}

export async function clearTestDB(): Promise<void> {
  const collections = await mongoose.connection.db!.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
}
