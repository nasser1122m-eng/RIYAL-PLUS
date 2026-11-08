BEGIN;

-- Structured eligibility. Every column is nullable: NULL means the bank has not
-- published the condition («غير معلن»), and the site never hides a card for it.
ALTER TABLE credit_cards
  ADD COLUMN IF NOT EXISTS salary_transfer_required boolean,
  ADD COLUMN IF NOT EXISTS applicant_residency text,
  ADD COLUMN IF NOT EXISTS employer_types text[];

-- The visitor's own situation for «أتأهل لها», saved when signed in.
CREATE TABLE IF NOT EXISTS user_situations (
  user_id integer PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  situation jsonb NOT NULL,
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

COMMIT;
