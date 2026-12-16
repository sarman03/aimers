import { spawn } from "node:child_process";
import { MongoMemoryServer } from "mongodb-memory-server";
import { connectDB, disconnectDB } from "@/lib/db/connect";
import { seed } from "@/lib/seed/seed";

async function main() {
  const mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri("aimers-e2e");
  await connectDB(uri);
  await seed({ whatsappNumber: "919876543210", contactPhone: "+91 98765 43210", contactEmail: "hello@example.com" });
  await disconnectDB();

  const child = spawn("npx", ["next", "dev", "--port", "3100"], {
    stdio: "inherit",
    env: { ...process.env, MONGODB_URI: uri, NEXT_PUBLIC_SITE_URL: "http://localhost:3100" },
  });

  const shutdown = async (code = 0) => {
    child.kill("SIGTERM");
    await mongod.stop();
    process.exit(code);
  };
  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());
  child.on("exit", (code) => void shutdown(code ?? 0));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
