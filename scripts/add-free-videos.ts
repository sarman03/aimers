import { connectDB, disconnectDB } from "@/lib/db/connect";
import { addFreeVideos } from "@/lib/seed/free-videos";

/** `npm run add-free-videos`: puts the first YouTube videos on the Free resources page. Safe to run again. */
async function main() {
  await connectDB();
  const added = await addFreeVideos();
  console.log(added.length ? `Added ${added.length} videos:\n- ${added.join("\n- ")}` : "All the videos are already there.");
  await disconnectDB();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
