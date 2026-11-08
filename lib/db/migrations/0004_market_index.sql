BEGIN;

-- «مؤشر ريال+» monthly editions. content and baseline are frozen when the
-- draft is generated and never rewritten after publishing.
CREATE TABLE IF NOT EXISTS market_index_editions (
  id serial PRIMARY KEY,
  month text NOT NULL,
  status text NOT NULL DEFAULT 'draft',
  intro_ar text,
  content jsonb NOT NULL,
  baseline jsonb NOT NULL,
  generated_at timestamp with time zone NOT NULL DEFAULT now(),
  published_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS market_index_editions_month_unique ON market_index_editions (month);

COMMIT;
