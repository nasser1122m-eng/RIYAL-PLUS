BEGIN;

-- «عروضك هذا الأسبوع»: weekly email consent, runs and per-user deliveries.
CREATE TABLE IF NOT EXISTS email_digest_subscriptions (
  user_id integer PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'off',
  opted_in_at timestamp with time zone,
  unsubscribed_at timestamp with time zone,
  unsubscribe_token text NOT NULL,
  invite_shown_at timestamp with time zone,
  covered_until timestamp with time zone,
  last_sent_at timestamp with time zone,
  card_facts jsonb,
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS email_digest_subscriptions_token_unique ON email_digest_subscriptions (unsubscribe_token);
CREATE INDEX IF NOT EXISTS email_digest_subscriptions_status_idx ON email_digest_subscriptions (status);

CREATE TABLE IF NOT EXISTS email_digest_runs (
  id serial PRIMARY KEY,
  week_key text NOT NULL,
  trigger text NOT NULL,
  status text NOT NULL DEFAULT 'running',
  lease_until timestamp with time zone,
  candidates integer NOT NULL DEFAULT 0,
  sent integer NOT NULL DEFAULT 0,
  skipped_empty integer NOT NULL DEFAULT 0,
  failed integer NOT NULL DEFAULT 0,
  note_ar text,
  started_at timestamp with time zone NOT NULL DEFAULT now(),
  finished_at timestamp with time zone
);
CREATE UNIQUE INDEX IF NOT EXISTS email_digest_runs_week_unique ON email_digest_runs (week_key);

CREATE TABLE IF NOT EXISTS email_digest_deliveries (
  id serial PRIMARY KEY,
  run_id integer NOT NULL REFERENCES email_digest_runs(id) ON DELETE CASCADE,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  item_count integer NOT NULL DEFAULT 0,
  provider_id text,
  error text,
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS email_digest_deliveries_run_user_unique ON email_digest_deliveries (run_id, user_id);

COMMIT;
