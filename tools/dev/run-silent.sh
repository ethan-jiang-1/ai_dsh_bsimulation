#!/usr/bin/env bash
set -euo pipefail
IFS=$'\n\t'

usage() {
  cat <<'EOF'
Usage: tools/dev/run-silent.sh <label> [--] <command...>
Run a noisy check silently: logs full stdout/stderr to runtime/logs/<label>.log,
prints one green line on exit 0, and emits <=40 trailing lines + log path on failure.
EOF
}

if [[ "${1:-}" == "-h" || "${1:-}" == "--help" ]]; then
  usage
  exit 0
fi

if [[ $# -lt 2 ]]; then
  usage >&2
  exit 2
fi

label=$1
shift

if [[ "${1:-}" == "--" ]]; then
  shift
fi

if [[ $# -lt 1 ]]; then
  usage >&2
  exit 2
fi

if [[ ! "$label" =~ ^[A-Za-z0-9._-]+$ ]]; then
  echo "run-silent: invalid label '$label' (allowed: [A-Za-z0-9._-]+)" >&2
  exit 2
fi

log_dir="${RUN_SILENT_LOG_DIR:-runtime/logs}"
mkdir -p "$log_dir"
log_file="$log_dir/${label}.log"

start_ts=$(date +%s)
set +e
"$@" >"$log_file" 2>&1
rc=$?
set -e
end_ts=$(date +%s)
elapsed=$((end_ts - start_ts))

if [[ $rc -eq 0 ]]; then
  printf '✓ %s (%ss)\n' "$label" "$elapsed"
  exit 0
fi

{
  printf '✗ %s failed (exit %s, %ss; fix hinted below; full log: %s)\n' "$label" "$rc" "$elapsed" "$log_file"
  tail -n 38 "$log_file" 2>/dev/null || true
} >&2
exit "$rc"
