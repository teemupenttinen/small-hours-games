#!/bin/bash
# matrix.sh <out.txt> [main:second:seed ...] : one whole night for every pair of fears (or only for those named), without drawing, one line each. STYLE=breaks for somebody who breaks the rule.
# Can be stopped and started again: pairs already in <out.txt> are skipped. Look for STUCK, GATE (a shut doorway), LOST, deaths, errors, and lines without "end card". Details of such nights stay in <out.txt>.d/
# Needs node tools/office/test/serve.mjs running. All 156 pairs took between a half and one hour on four cores.
set -u; [ $# -gt 0 ] || { sed -n 2,4p "$0"; exit 2; }
HERE=$(cd "$(dirname "$0")" && pwd); ROOT=$(cd "$HERE/../../../.." && pwd); mkdir -p "$(dirname "$1")"; OUT=$(cd "$(dirname "$1")" && pwd)/$(basename "$1"); shift; mkdir -p "$OUT.d"; touch "$OUT"
FEARS="call dark deep doctor double eyes fake fall hound hush party small tight"
if [ $# -eq 0 ]; then n=600; for m in $FEARS; do for s in $FEARS; do [ $m = $s ] || { set -- "$@" "$m:$s:$n"; n=$((n+1)); }; done; done; fi
one() {
  IFS=: read -r m s k <<< "$1"; grep -q "^$1 " "$OUT" && return; t="$OUT.d/$m-$s-$k.txt"
  (cd "$ROOT/tools/office/test" && LOGIC=1 T=150 LOG=0 SEED=$k "$HERE/queue.sh" node night.mjs "$m" "$s" - "${STYLE:-keeps}") > "$t" 2>&1
  echo "$1 $(grep -v RESULT "$t" | grep -oE 'end card after [0-9:]*|stopped.*|deaths +[0-9]+|errors +[0-9]+|STUCK.*|GATE.{0,40}|LOST.{0,40}|TypeError.*|Error: .*' | tr '\n' ';' | cut -c1-260)" >> "$OUT"
  if grep -q "end card" "$t" && ! grep -qE "GATE|LOST|STUCK|TypeError" "$t"; then rm -f "$t"; fi
}
export -f one; export OUT HERE ROOT; printf '%s\n' "$@" | xargs -P "${SLOTS:-2}" -I{} bash -c 'one {}'
echo "$(grep -c 'end card' "$OUT") of $(wc -l < "$OUT") nights reached the end card. To look at:"; grep -vE "end card.*deaths +0;.*errors +0" "$OUT"; grep -E "STUCK|GATE|LOST" "$OUT" || true
