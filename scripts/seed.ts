import { connectDB, disconnectDB } from "@/lib/db/connect";
import { seed } from "@/lib/seed/seed";
import { seedUser } from "@/lib/seed/seed-users";

async function main() {
  await connectDB();
  const summary = await seed({
    whatsappNumber: process.env.SEED_WHATSAPP_NUMBER || undefined,
    contactPhone: process.env.SEED_CONTACT_PHONE || undefined,
    contactEmail: process.env.SEED_CONTACT_EMAIL || undefined,
  });
  console.log("Seed complete:", summary);
  if (process.env.SEED_ADMIN_EMAIL) {
    const result = await seedUser({ email: process.env.SEED_ADMIN_EMAIL, name: process.env.SEED_ADMIN_NAME || "Aimers Admin", role: "admin" });
    console.log(`Admin ${process.env.SEED_ADMIN_EMAIL}: ${result}`);
  }
  await disconnectDB();
}

main().catch(async (err) => {
  console.error(err);
  await disconnectDB();
  process.exit(1);
});
