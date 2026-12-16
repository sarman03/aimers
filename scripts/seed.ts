import { connectDB, disconnectDB } from "@/lib/db/connect";
import { seed } from "@/lib/seed/seed";

async function main() {
  await connectDB();
  const summary = await seed({
    whatsappNumber: process.env.SEED_WHATSAPP_NUMBER || undefined,
    contactPhone: process.env.SEED_CONTACT_PHONE || undefined,
    contactEmail: process.env.SEED_CONTACT_EMAIL || undefined,
  });
  console.log("Seed complete:", summary);
  await disconnectDB();
}

main().catch(async (err) => {
  console.error(err);
  await disconnectDB();
  process.exit(1);
});
