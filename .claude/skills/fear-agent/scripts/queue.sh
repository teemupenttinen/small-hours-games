#!/bin/bash
# queue.sh <command...> : runs a browser test when a slot is free, so that many agents can share one machine.
# LOGIC=1 (nothing drawn) and drawing have two slots each; SLOTS=<n> changes that. T=<seconds> stops a run that hangs (200 without drawing, 900 with). FREE_MB: memory that must be free first (Linux). Needs flock and timeout.
set -u; [ $# -gt 0 ] || { sed -n 2,3p "$0"; exit 2; }
command -v flock >/dev/null && command -v timeout >/dev/null || { echo "queue.sh needs flock and timeout (macOS: brew install flock coreutils)" >&2; exit 2; }
D=${QUEUE_DIR:-${TMPDIR:-/tmp}/horror-queue}; mkdir -p "$D"; K=$([ -n "${LOGIC:-}" ] && echo logic || echo draw)
free_mb() { [ -r /proc/meminfo ] && awk '/MemAvailable/{print int($2/1024)}' /proc/meminfo || echo 999999; }
exec 7>"$D/next.$K"; flock 7                                   # first come, first served
while :; do
  for s in $(seq "${SLOTS:-2}"); do
    exec 9>"$D/$K.$s"
    if flock -n 9; then exec 7>&-; until [ "$(free_mb)" -gt "${FREE_MB:-3000}" ]; do sleep 1; done; timeout "${T:-$([ $K = logic ] && echo 200 || echo 900)}" "$@"; exit $?; fi
  done
  sleep 0.3
done
