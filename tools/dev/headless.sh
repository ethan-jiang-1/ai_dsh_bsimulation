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
node "$repo/tools/dev/lib/headless-store.mjs" --home "$DSH_HOME" >/dev/null
exec pnpm -s dsh --profile headless "$@"
