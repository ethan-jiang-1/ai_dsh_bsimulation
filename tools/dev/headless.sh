#!/usr/bin/env bash
# Canonical one-shot headless entry: it mounts the local credential store into
# the headless profile, then runs the vendored CLI. Never write ~/.dsh.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
# Never inherit a global DSH_HOME: this wrapper always uses the isolated home
# unless BSIM_DSH_HOME names another directory under the repo runtime.
export DSH_HOME="${BSIM_DSH_HOME:-$repo/runtime/harness-home}"
case "$DSH_HOME" in
  "$repo"/runtime/*) ;;
  *) echo "tools/dev/headless.sh: refusing DSH_HOME=$DSH_HOME (must be under $repo/runtime)" >&2; exit 2 ;;
esac
cd "$repo"
# This machine's outer sandbox cannot host a nested seatbelt, so the default
# workspace-write would fail closed on the first bash call and ask for
# escalation (a headless run cannot answer). The dev GUI resolves the same
# local file; see docs/engineering/dev-environment.md.
if [ -z "${DSH_PERMISSION_MODE:-}" ] && [ -f "$repo/runtime/dev-permission-mode" ]; then
  DSH_PERMISSION_MODE="$(sed -n '1{s/[[:space:]]//g;p;q;}' "$repo/runtime/dev-permission-mode")"
  export DSH_PERMISSION_MODE
fi
node "$repo/tools/dev/lib/headless-store.mjs" --home "$DSH_HOME" >/dev/null
exec pnpm -s dsh --profile headless "$@"
