#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../../../../.." && pwd)"
cd "$ROOT"
[ -f .env ] && set -a && . ./.env && set +a

if [ -f .lbs-runtime.pid ] && kill -0 "$(cat .lbs-runtime.pid)" 2>/dev/null; then
  echo "LBS is already running with PID $(cat .lbs-runtime.pid)."
  exit 0
fi

nohup npm run dev > .lbs-runtime.log 2>&1 &
PID=$!
echo "$PID" > .lbs-runtime.pid

API_URL="http://${HOST:-127.0.0.1}:${API_PORT:-3000}/api/health"
UI_URL="http://${HOST:-127.0.0.1}:${FRONTEND_PORT:-5173}"
API_READY=false
UI_READY=false
for _ in {1..120}; do
  if ! kill -0 "$PID" 2>/dev/null; then break; fi
  if curl -fsS "$API_URL" >/dev/null 2>&1; then API_READY=true; fi
  if curl -fsS "$UI_URL" >/dev/null 2>&1; then UI_READY=true; fi
  if [ "$API_READY" = true ] && [ "$UI_READY" = true ]; then break; fi
  sleep 0.25
done
if [ "$API_READY" != true ] || [ "$UI_READY" != true ]; then
  echo "The LBS API and UI did not both become ready. Review $ROOT/.lbs-runtime.log" >&2
  tail -n 30 .lbs-runtime.log >&2 || true
  kill -TERM "$PID" 2>/dev/null || true
  rm -f .lbs-runtime.pid
  exit 1
fi

echo "Started LBS with owned PID $PID"
echo "UI: $UI_URL"
echo "API: $API_URL"
echo "Logs: $ROOT/.lbs-runtime.log"
