#!/usr/bin/env bash
# Canonical one-shot headless entry: it mounts the local credential store into
# the headless profile, then runs the vendored CLI. Never write ~/.dsh.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
# Never inherit a global DSH_HOME: this wrapper always uses the isolated home
# unless BSIM_DSH_HOME names another directory under the repo runtime.
export DSH_HOME="${BSIM_DSH_HOME:-$repo/runtime/harness-home}"
# Canonicalize before checking containment so `..` or symlinks cannot escape runtime/.
canon_runtime="$(node -e 'const fs=require("node:fs"),p=require("node:path");const r=p.resolve(process.argv[1]);console.log(fs.existsSync(r)?fs.realpathSync(r):r)' "$repo/runtime")"
canon_home="$(node -e 'const fs=require("node:fs"),p=require("node:path");const t=p.resolve(process.argv[1]);let c=t;const tail=[];while(!fs.existsSync(c)&&c!==p.dirname(c)){tail.unshift(p.basename(c));c=p.dirname(c);}const base=fs.existsSync(c)?fs.realpathSync(c):c;console.log(tail.length?p.join(base,...tail):base)' "$DSH_HOME")"
case "$canon_home" in
  "$canon_runtime"/*) ;;
  *) echo "tools/dev/headless.sh: refusing DSH_HOME=$DSH_HOME (must be under $repo/runtime)" >&2; exit 2 ;;
esac
export DSH_HOME="$canon_home"
cd "$repo"
# This machine's outer sandbox cannot host a nested seatbelt, so the default
# workspace-write would fail closed on the first bash call and ask for
# escalation (a headless run cannot answer). The dev GUI resolves the same
# local file; see docs/engineering/dev-environment.md.
if [ -z "${DSH_PERMISSION_MODE:-}" ] && [ -f "$repo/runtime/dev-permission-mode" ]; then
  DSH_PERMISSION_MODE="$(sed -n '1{s/[[:space:]]//g;p;q;}' "$repo/runtime/dev-permission-mode")"
  export DSH_PERMISSION_MODE
fi
node "$repo/tools/dev/lib/headless-store.ts" --home "$DSH_HOME" >/dev/null
exec pnpm -s dsh --profile headless "$@"
