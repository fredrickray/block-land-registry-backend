import { createApp } from "./app";
import { connectDB } from "./db";
import { env } from "./env";
import { seedDemoData } from "./blockchain/ledger";

async function main() {
  await connectDB();

  if (env.SEED_DEMO) {
    await seedDemoData();
  }

  const app = createApp();
  app.listen(env.PORT, () => {
    // eslint-disable-next-line no-console
    console.log(`[block-land-registry-backend] listening on :${env.PORT}`);
  });
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});

