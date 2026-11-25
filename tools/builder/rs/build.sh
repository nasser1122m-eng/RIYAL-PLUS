#!/bin/bash
cd /home/claude/w/deploy/repo/artifacts/qaren && NODE_ENV=production BASE_PATH=/ node node_modules/vite/bin/vite.js build 2>&1 | grep -iE "error|built in|warning: " | head -8
