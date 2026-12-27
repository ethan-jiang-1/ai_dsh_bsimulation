#!/usr/bin/env bash
set -euo pipefail
IFS=$'\n\t'

usage() {
  cat <<'EOF'
Usage: tools/dev/run-silent.sh <label> [--] <command...>
       tools/dev/run-silent.sh [--timeout <seconds>] <label> [--] <command...>
Run a noisy check silently: logs full stdout/stderr to runtime/logs/<label>.log,
prints one green line on exit 0, and emits <=40 trailing lines + log path on failure.
--timeout (or RUN_SILENT_TIMEOUT) stops a hung command after N seconds and exits 124,
because a run that never returns produces no verdict at all.
EOF
}

if [[ "${1:-}" == "-h" || "${1:-}" == "--help" ]]; then
  usage
  exit 0
fi

# Parse the optional watchdog flag before the positional label. PORTABLE_TIMEOUT is
# in seconds; macOS has no `timeout(1)`, and a probe that hangs without a verdict
# costs a whole session (BUG-334), so the bound lives here.
timeout_s="${RUN_SILENT_TIMEOUT:-0}"
if [[ "${1:-}" == "--timeout" ]]; then
  if [[ $# -lt 2 ]]; then
    echo "run-silent: --timeout needs <seconds>" >&2
    exit 2
  fi
  timeout_s="$2"
  shift 2
fi
if [[ ! "$timeout_s" =~ ^[0-9]+$ ]]; then
  echo "run-silent: timeout '$timeout_s' is not a whole number of seconds" >&2
  exit 2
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

if [ -z "${NODE_COMPILE_CACHE+x}" ] && [ -z "${NODE_DISABLE_COMPILE_CACHE:-}" ]; then
  _ncc_base="${XDG_CACHE_HOME:-}"
  if [ -z "$_ncc_base" ] && [ -n "${HOME:-}" ]; then _ncc_base="$HOME/.cache"; fi
  if [ -n "$_ncc_base" ]; then export NODE_COMPILE_CACHE="$_ncc_base/node-compile-cache"; fi
  unset _ncc_base
fi

# The watchdog value was parsed above, before the positional label.

start_ts=$(date +%s)
set +e
if [[ "$timeout_s" -gt 0 ]]; then
  # Job control puts the background command in its own process group (PGID =
  # cmd_pid) on both macOS bash 3.2 and Linux; the watchdog can then signal the
  # whole tree instead of only the direct child. `exec` makes cmd_pid the
  # command itself, and redirecting the wait keeps bash's job notice off stderr.
  timeout_flag=$(mktemp "${TMPDIR:-/tmp}/run-silent-timeout.XXXXXX")
  rm -f "$timeout_flag"
  set -m
  ( exec "$@" >"$log_file" 2>&1 </dev/null ) &
  cmd_pid=$!
  set +m
  # Single-process watchdog (no child `sleep` to orphan on fast exit or bash
  # 3.2 setpgid/fork races). Killing $watch_pid atomically removes the timer.
  node -e '
    const fs = require("node:fs");
    const [flag, pidRaw, secsRaw] = process.argv.slice(1);
    const pid = Number(pidRaw);
    const ms = Number(secsRaw) * 1000;
    const t = setTimeout(() => {
      try { fs.writeFileSync(flag, "1"); } catch {}
      try { process.kill(-pid, "SIGTERM"); } catch {}
      setTimeout(() => {
        try { process.kill(-pid, "SIGKILL"); } catch {}
        process.exit(0);
      }, 3000);
    }, ms);
    void t;
  ' "$timeout_flag" "$cmd_pid" "$timeout_s" >/dev/null 2>&1 </dev/null &
  watch_pid=$!
  wait "$cmd_pid" 2>/dev/null
  rc=$?
  kill -KILL "$watch_pid" 2>/dev/null || true
  wait "$watch_pid" 2>/dev/null || true
  timed_out=0
  if [[ -f "$timeout_flag" ]]; then
    timed_out=1
    rm -f "$timeout_flag"
  fi
  elapsed=$(( $(date +%s) - start_ts ))
  if [[ "$timed_out" -eq 1 ]]; then
    # The watchdog stops after TERM, so its KILL escalation never runs when the
    # direct child exits first. Finish the whole group before returning 124.
    kill -KILL -- "-$cmd_pid" 2>/dev/null
    for _ in 1 2 3 4 5 6 7 8 9 10; do
      kill -0 -- "-$cmd_pid" 2>/dev/null || break
      sleep 0.2
    done
    printf '✗ %s exceeded %ss and was stopped (exit %s; full log: %s)\n' "$label" "$timeout_s" "$rc" "$log_file" >&2
    tail -n 38 "$log_file" 2>/dev/null || true
    exit 124
  fi
else
  "$@" >"$log_file" 2>&1
  rc=$?
fi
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
