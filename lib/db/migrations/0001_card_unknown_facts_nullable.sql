BEGIN;

-- Preserve all existing values; only allow future records to express unknowns.
ALTER TABLE credit_cards
  ALTER COLUMN annual_fee DROP NOT NULL,
  ALTER COLUMN annual_fee DROP DEFAULT,
  ALTER COLUMN min_salary DROP NOT NULL,
  ALTER COLUMN min_salary DROP DEFAULT,
  ALTER COLUMN foreign_tx_fee DROP NOT NULL,
  ALTER COLUMN foreign_tx_fee DROP DEFAULT,
  ALTER COLUMN summary_ar DROP NOT NULL,
  ALTER COLUMN summary_ar DROP DEFAULT,
  ALTER COLUMN earn_rates DROP NOT NULL,
  ALTER COLUMN earn_rates DROP DEFAULT;

COMMIT;