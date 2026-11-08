import { pool } from "@workspace/db";
import { seedInsuranceAndLoans } from "./insurance-loans";

async function main(): Promise<void> {
  const result = await seedInsuranceAndLoans();
  if (result.skipped) {
    console.log("Sample insurance and finance data was removed by the owner; not seeding it again.");
    await pool.end();
    return;
  }
  console.log(
    `Sample insurance plans inserted: ${result.insuranceInserted}; sample finance products inserted: ${result.loansInserted} (existing slugs were left untouched).`,
  );
  await pool.end();
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
