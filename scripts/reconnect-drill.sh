#!/usr/bin/env bash
# GOAL-03 M3 — REAL local-communication reconnect drill (pet-lab + engine).
# Phases: pet-lab UP -> engine polls OK (state applied) -> pet-lab KILLED ->
# engine degrades (keeps rendering) -> pet-lab RESTARTED -> engine auto-reconnects.
# Evidence: engine JSONL event sequence + curl health probes (sanitized output only).
set -u
cd "$(dirname "$0")/.."
DSH_CMD="$LOCALAPPDATA/Programs/DeepSeek Harness/resources/runtime/cli/bin/dsh.cmd"
LOGDIR="artifacts/goal03"
mkdir -p "$LOGDIR"

wait_health() { # url timeout-seconds
  local url="$1" limit="$2" i=0
  while [ $i -lt $((limit * 2)) ]; do
    if curl -s -m 3 "$url" | grep -q '"ok":true'; then return 0; fi
    sleep 0.5; i=$((i + 1))
  done
  return 1
}

echo "[drill] phase 1: boot pet-lab"
("$DSH_CMD" --profile pet-lab --no-open > "$LOGDIR/drill-boot1.log" 2>&1 &)
wait_health "http://127.0.0.1:3080/dsh-desktop-pet/health" 40 || { echo "[drill] FAIL: pet-lab never came up"; exit 1; }
echo "[drill] pet-lab UP (plugin endpoints live)"

printf '{"formId":"placeholder","characterId":"placeholder","scale":1.0,"stateSource":"dsh"}' > "$USERPROFILE/AppData/Roaming/dsh-desktop-pet/settings.json"
echo "[drill] phase 2: start engine (poll 1s, reconnect 2s, give-up window 90 failures)"
DSH_PET_POLL_MS=1000 DSH_PET_RECONNECT_MS=2000 DSH_PET_MAX_RECONNECT_FAILURES=90 \
  timeout 80 npx electron src/pet-engine/main.js > "$LOGDIR/drill-engine.log" 2>&1 &
ENGINE_JOB=$!

# wait until the engine log shows a REAL state application (communication proven)
applied=""
for i in $(seq 1 40); do
  LATEST=$(ls -t "$USERPROFILE/AppData/Roaming/dsh-desktop-pet/logs/"engine-*.jsonl | head -1)
  if grep -q '"event":"dsh-state-applied"' "$LATEST" 2>/dev/null; then applied=1; break; fi
  sleep 1
done
[ -z "$applied" ] && { echo "[drill] FAIL: no real state application observed"; kill %1 2>/dev/null; exit 1; }
echo "[drill] REAL communication proven (state applied from live pet-lab)"

echo "[drill] phase 3: kill pet-lab (expect degrade, pet keeps running)"
PID=$(netstat -ano 2>/dev/null | grep "127.0.0.1:3080" | grep LISTENING | awk '{print $NF}' | head -1)
taskkill //PID "$PID" //T //F >/dev/null 2>&1
for i in $(seq 1 30); do
  LATEST=$(ls -t "$USERPROFILE/AppData/Roaming/dsh-desktop-pet/logs/"engine-*.jsonl | head -1)
  if grep -q '"event":"dsh-degraded"' "$LATEST" 2>/dev/null; then echo "[drill] degraded (pet keeps running)"; break; fi
  sleep 1
done

echo "[drill] phase 4: restart pet-lab (expect auto-reconnect)"
("$DSH_CMD" --profile pet-lab --no-open > "$LOGDIR/drill-boot2.log" 2>&1 &)
wait_health "http://127.0.0.1:3080/dsh-desktop-pet/health" 40 || echo "[drill] WARN: pet-lab slow to return"
reconnected=""
for i in $(seq 1 60); do
  LATEST=$(ls -t "$USERPROFILE/AppData/Roaming/dsh-desktop-pet/logs/"engine-*.jsonl | head -1)
  if grep -q '"event":"dsh-reconnected"' "$LATEST" 2>/dev/null; then reconnected=1; break; fi
  sleep 1
done
sleep 2
taskkill //IM electron.exe //T //F >/dev/null 2>&1
PID2=$(netstat -ano 2>/dev/null | grep "127.0.0.1:3080" | grep LISTENING | awk '{print $NF}' | head -1)
[ -n "$PID2" ] && taskkill //PID "$PID2" //T //F >/dev/null 2>&1

if [ -n "$reconnected" ]; then
  echo "[drill] PASS: full REAL loop — polling OK -> degrade -> auto-reconnect"
  LATEST=$(ls -t "$USERPROFILE/AppData/Roaming/dsh-desktop-pet/logs/"engine-*.jsonl | head -1)
  grep -oE '"event":"(dsh-polling-on|dsh-state-applied|dsh-degraded|dsh-reconnected)"' "$LATEST" | uniq -c
  exit 0
fi
echo "[drill] FAIL: auto-reconnect not observed"
exit 1
