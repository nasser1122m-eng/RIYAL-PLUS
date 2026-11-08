BEGIN;

ALTER TABLE banks
  DROP COLUMN IF EXISTS verification_status,
  DROP COLUMN IF EXISTS last_verified_at;

ALTER TABLE credit_cards
  DROP COLUMN IF EXISTS verification_status,
  DROP COLUMN IF EXISTS last_verified_at;

ALTER TABLE companies
  DROP COLUMN IF EXISTS verification_status,
  DROP COLUMN IF EXISTS last_verified_at;

ALTER TABLE offers
  DROP COLUMN IF EXISTS verification_status,
  DROP COLUMN IF EXISTS last_verified_at;

ALTER TABLE investment_platforms
  DROP COLUMN IF EXISTS verification_status,
  DROP COLUMN IF EXISTS last_verified_at;

ALTER TABLE investment_products
  DROP COLUMN IF EXISTS verification_status,
  DROP COLUMN IF EXISTS last_verified_at;

ALTER TABLE card_fees
  DROP COLUMN IF EXISTS verification_status,
  DROP COLUMN IF EXISTS last_verified_at;

ALTER TABLE card_benefits
  DROP COLUMN IF EXISTS verification_status,
  DROP COLUMN IF EXISTS last_verified_at;

ALTER TABLE card_rewards
  DROP COLUMN IF EXISTS verification_status,
  DROP COLUMN IF EXISTS last_verified_at;

ALTER TABLE investment_platform_fees
  DROP COLUMN IF EXISTS verification_status,
  DROP COLUMN IF EXISTS last_verified_at;

COMMIT;