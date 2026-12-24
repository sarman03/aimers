/** Logs every student out once, so nobody starts the one-device rule with two logins: npm run sign-out-students */
import mongoose from "mongoose";
import { signOutAllStudents } from "@/lib/auth/single-login";
import { connectDB, disconnectDB } from "@/lib/db/connect";

async function main() {
  await connectDB();
  console.log(`Ended ${await signOutAllStudents(mongoose.connection.db!)} student logins.`);
  await disconnectDB();
}

main().catch(async (err) => {
  console.error(err);
  await disconnectDB();
  process.exit(1);
});
