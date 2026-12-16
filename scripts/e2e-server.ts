import { spawn } from "node:child_process";
import { MongoMemoryServer } from "mongodb-memory-server";
import { connectDB, disconnectDB } from "@/lib/db/connect";
import { seed } from "@/lib/seed/seed";
import { seedUser } from "@/lib/seed/seed-users";

async function main() {
  const mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri("aimers-e2e");
  await connectDB(uri);
  await seed({ whatsappNumber: "919876543210", contactPhone: "+91 98765 43210", contactEmail: "hello@example.com" });
  await seedUser({ email: "admin@example.com", name: "Aimers Admin", role: "admin" });
  await seedUser({ email: "teacher@example.com", name: "Test Teacher", role: "teacher" });
  await seedUser({ email: "teacher2@example.com", name: "Second Teacher", role: "teacher" }); // used only by the wrong-code test
  await seedUser({ email: "catalog-admin@example.com", name: "Catalogue Admin", role: "admin" }); // used only by admin-catalogue.spec.ts
  await seedUser({ email: "content-admin@example.com", name: "Content Admin", role: "admin" }); // used only by admin-content.spec.ts
  await seedUser({ email: "buyer@example.com", name: "Bhavna Buyer", role: "student" }); // used only by payments.spec.ts
  await seedUser({ email: "payments-admin@example.com", name: "Payments Admin", role: "admin" }); // used only by payments.spec.ts
  await disconnectDB();

  // Never use real SMTP in e2e runs: emails go to the dev outbox instead.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { SMTP_USER, SMTP_PASS, ...env } = process.env;
  const child = spawn("npx", ["next", "dev", "--port", "3100"], {
    stdio: "inherit",
    env: {
      ...env,
      MONGODB_URI: uri,
      NEXT_PUBLIC_SITE_URL: "http://localhost:3100",
      BETTER_AUTH_SECRET: "e2e-secret-e2e-secret-e2e-secret-1234",
      BETTER_AUTH_URL: "http://localhost:3100",
      OTP_IP_HOURLY_LIMIT: "100000",
      ENQUIRY_IP_HOURLY_LIMIT: "100000",
    },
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
