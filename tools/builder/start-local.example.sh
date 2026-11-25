#!/bin/bash
# Example only. Runs the real API server on a local Postgres and serves the built site, for tests.
# Copy to start-local.sh (never commit that copy) and put real local values in place of the CHANGE_ME ones.
REPO=/path/to/RIYAL-PLUS
cd "$REPO/artifacts/api-server"
pkill -f "src/index.ts" 2>/dev/null; sleep 1
export PORT=5188 NODE_ENV=production
export DATABASE_URL=CHANGE_ME_local_postgres_url
export SESSION_SECRET=CHANGE_ME
export CASHBACK_ADMIN_KEY=CHANGE_ME
export CLERK_SECRET_KEY=CHANGE_ME CLERK_PUBLISHABLE_KEY=CHANGE_ME
export WEB_DIST_DIR="$REPO/artifacts/qaren/dist/public"
setsid nohup npx tsx src/index.ts > /tmp/riyalplus-server.log 2>&1 < /dev/null &
for i in $(seq 1 40); do curl -s -m 2 localhost:5188/api/cashback/health >/dev/null && break; sleep 1; done
curl -s -m 5 localhost:5188/api/cashback/health; echo
