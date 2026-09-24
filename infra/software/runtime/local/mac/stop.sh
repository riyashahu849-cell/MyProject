#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../../../../.." && pwd)"
cd "$ROOT"

if [ ! -f .lbs-runtime.pid ]; then
  echo "No LBS-owned PID file exists. Nothing to stop."
  exit 0
fi

PID="$(cat .lbs-runtime.pid)"
if kill -0 "$PID" 2>/dev/null; then
  kill_tree() {
    local parent="$1"
    local child
    while read -r child; do
      [ -n "$child" ] && kill_tree "$child"
    done < <(pgrep -P "$parent" 2>/dev/null || true)
    kill -TERM "$parent" 2>/dev/null || true
  }
  kill_tree "$PID"
  echo "Stopped LBS process $PID and its owned children."
else
  echo "Recorded process $PID is not running."
fi
rm -f .lbs-runtime.pid
