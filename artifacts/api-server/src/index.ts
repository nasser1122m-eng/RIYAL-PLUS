import app from "./app";
import { startRuntime } from "./ai/runtime";
import { logger } from "./lib/logger";
import { seedIfEmpty } from "./seed";
import { seedAiTeamDefaults } from "./seed/ai-seed";
import { seedInsuranceAndLoansIfEmpty } from "./seed/insurance-loans";
import { seedSampleRewards, seedShopRewards } from "./seed/loyalty-rewards";
import { startEmailDigestScheduler } from "./lib/email-digest-runner";
import { warmEstimateCurve } from "./routes/advisor";
import { warmPublicObjectCache } from "./routes/storage";

const rawPort = process.env["PORT"] || "5000";

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

// Open the door first: the site and API answer at once, even while a sleeping database (Neon) wakes up.
// Seeding and the AI runtime follow in the background (6 Nov 2026: a slow wake-up kept the port closed for over a minute).
app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
  // The home's seal asks for the estimate curve; working it out once here spares the first visitor the wait.
  setTimeout(() => {
    warmEstimateCurve()
      .then((count) => logger.info({ count }, "Pre-worked the estimate curve"))
      .catch((err: unknown) => logger.warn({ err }, "Could not pre-work the estimate curve"));
  }, 20_000).unref();
  warmPublicObjectCache()
    .then((count) => logger.info({ count }, "Pre-loaded public images"))
    .catch((err: unknown) => logger.warn({ err }, "Could not pre-load public images"));
});

seedIfEmpty()
  .then(async () => {
    // Sample shelves for insurance, finance and points rewards. A failure here must not stop the AI runtime.
    try {
      await seedInsuranceAndLoansIfEmpty();
      const added = await seedSampleRewards();
      if (added > 0) logger.info({ added }, "Example points rewards added");
      const shop = await seedShopRewards();
      if (shop > 0) logger.info({ shop }, "Rewards-shop gift cards added (examples until a supplier is signed)");
    } catch (err) {
      logger.error({ err }, "تعذر إضافة البيانات التجريبية للتأمين والتمويل والمكافآت");
    }
  })
  .then(() => seedAiTeamDefaults())
  .then(() => startRuntime())
  .catch((err: unknown) => {
    // Startup preparation must be visible, but the API keeps serving so administrators can inspect and recover.
    logger.error({ err }, "تعذر إكمال تهيئة الخادم أو تشغيل فريق الذكاء الاصطناعي");
  })
  .finally(() => {
    startEmailDigestScheduler();
  });
