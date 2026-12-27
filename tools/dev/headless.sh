#!/usr/bin/env bash
# Canonical one-shot headless entry: it mounts the local credential store into
# the headless profile, then runs the vendored CLI. Never write ~/.dsh.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
if [ -z "${NODE_COMPILE_CACHE+x}" ] && [ -z "${NODE_DISABLE_COMPILE_CACHE:-}" ]; then
  _ncc_base="${XDG_CACHE_HOME:-}"
  if [ -z "$_ncc_base" ] && [ -n "${HOME:-}" ]; then _ncc_base="$HOME/.cache"; fi
  if [ -n "$_ncc_base" ]; then export NODE_COMPILE_CACHE="$_ncc_base/node-compile-cache"; fi
  unset _ncc_base
fi
# Never inherit a global DSH_HOME: this wrapper always uses the isolated home
# unless BSIM_DSH_HOME names another directory under the repo runtime.
export DSH_HOME="${BSIM_DSH_HOME:-$repo/runtime/harness-home}"
# Canonicalize (including dangling symlinks) before checking containment so `..` or symlinks cannot escape runtime/.
canon_runtime="$(node -e 'const fs=require("node:fs"),p=require("node:path");const r=p.resolve(process.argv[1]);console.log(fs.existsSync(r)?fs.realpathSync(r):r)' "$repo/runtime")"
canon_home="$(node -e '
const fs = require("node:fs"), p = require("node:path");
function canon(target, depth = 0) {
  if (depth > 40) process.exit(2);
  let cur = p.resolve(target);
  const parts = [];
  while (true) {
    let st = null;
    try { st = fs.lstatSync(cur); } catch {}
    if (st && st.isSymbolicLink()) {
      const link = fs.readlinkSync(cur);
      const next = p.isAbsolute(link) ? link : p.resolve(p.dirname(cur), link);
      return canon(parts.length ? p.join(next, ...parts) : next, depth + 1);
    }
    if (st) {
      const base = fs.realpathSync(cur);
      return parts.length ? p.join(base, ...parts) : base;
    }
    const parent = p.dirname(cur);
    if (parent === cur) return parts.length ? p.join(cur, ...parts) : cur;
    parts.unshift(p.basename(cur));
    cur = parent;
  }
}
console.log(canon(process.argv[1]));
' "$DSH_HOME")"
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
