import { syncFromReadwise } from "../src/lib/sync";
import { getDb } from "../src/lib/db";

async function main() {
  const token = process.env.READWISE_TOKEN;
  if (!token) {
    console.error("Set READWISE_TOKEN environment variable.");
    console.error("Get yours at: https://readwise.io/access_token");
    process.exit(1);
  }

  console.log("Syncing from Readwise Reader...");
  await syncFromReadwise(token);

  const db = getDb();
  const total = (db.prepare("SELECT COUNT(*) as count FROM documents").get() as { count: number }).count;
  console.log(`Database now has ${total} documents.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
