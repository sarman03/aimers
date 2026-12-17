import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { Batch, Course, Enrolment } from "@/lib/db/models";
import { connectDB, disconnectDB } from "@/lib/db/connect";
import { seed } from "@/lib/seed/seed";
import { seedUser } from "@/lib/seed/seed-users";

/** Gives a seeded student an active enrolment in the course's first batch (classes.spec.ts). */
async function enrolForE2E(email: string, courseSlug: string) {
  const user = await mongoose.connection.db!.collection("users").findOne({ email });
  const course = await Course.findOne({ slug: courseSlug }).lean();
  const batch = await Batch.findOne({ course: course!._id }).sort({ startDate: 1 }).lean();
  await Enrolment.create({
    student: user!._id, course: course!._id, batch: batch!._id, status: "active", source: "admin_grant",
    validFrom: new Date(), validUntil: new Date(Date.now() + 365 * 86_400_000),
  });
}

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
  await seedUser({ email: "classes-admin@example.com", name: "Classes Admin", role: "admin" }); // used only by classes.spec.ts
  await seedUser({ email: "class-student@example.com", name: "Charan Student", role: "student" }); // used only by classes.spec.ts
  await enrolForE2E("class-student@example.com", "university-entrance-foundation-2027");
  await seedUser({ email: "materials-admin@example.com", name: "Materials Admin", role: "admin" }); // used only by materials.spec.ts
  await seedUser({ email: "materials-student@example.com", name: "Meera Student", role: "student" }); // used only by materials.spec.ts
  await seedUser({ email: "materials-outsider@example.com", name: "Om Outsider", role: "student" }); // used only by materials.spec.ts
  await enrolForE2E("materials-student@example.com", "university-entrance-foundation-2027");
  await seedUser({ email: "questions-admin@example.com", name: "Quentin Admin", role: "admin" }); // used only by questions.spec.ts
  await disconnectDB();

  // Never use real SMTP in e2e runs: emails go to the dev outbox instead.
  // Likewise uploads go to a throwaway folder, never to R2.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { SMTP_USER, SMTP_PASS, R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, ...env } = process.env;
  const storageDir = mkdtempSync(path.join(tmpdir(), "aimers-e2e-storage-"));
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
      LOCAL_STORAGE_DIR: storageDir,
    },
  });

  const shutdown = async (code = 0) => {
    child.kill("SIGTERM");
    await mongod.stop();
    rmSync(storageDir, { recursive: true, force: true });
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
