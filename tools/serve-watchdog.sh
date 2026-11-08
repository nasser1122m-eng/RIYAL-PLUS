#!/bin/zsh
# Keeps the production server alive on :5100 while the team works. Restarts it if the process dies.
export PATH=$HOME/.riyalplus/node/bin:$PATH
cd /Users/nasser/Downloads/riyal-plus
LOG=/Users/nasser/.claude/jobs/4466def3/tmp/server.log
while true; do
  if ! pgrep -f 'api-server/dist/index.mjs' >/dev/null; then
    echo "$(date) restarting server" >> $LOG
    NODE_ENV=production nohup node --env-file=.env --enable-source-maps artifacts/api-server/dist/index.mjs >> $LOG 2>&1 &
    sleep 60
  fi
  sleep 10
done
