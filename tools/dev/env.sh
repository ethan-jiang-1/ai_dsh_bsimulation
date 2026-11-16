#!/usr/bin/env bash
# tools/dev/env.sh — dual-home isolation + pinned DSH submodule baseline.
# Source this file; do not execute it.
#
# Data plane: DSH_HOME is forced to this repo's runtime/harness-home.
# Code plane: bare `dsh` is intercepted to the pinned submodule source; `command dsh`
# is the explicit escape to the daily global install.
set -u

_repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

# Data plane: unconditional override. A coding session may inherit DSH_HOME=~/.dsh,
# and a ${DSH_HOME:-...} default would silently keep the daily home.
if [ -n "${DSH_HOME:-}" ] && [ "$DSH_HOME" != "$_repo_root/runtime/harness-home" ]; then
  echo "tools/dev/env.sh: overriding DSH_HOME ($DSH_HOME -> runtime/harness-home)" >&2
fi
export DSH_HOME="$_repo_root/runtime/harness-home"
mkdir -p "$DSH_HOME"

# Code plane: dsh = pinned submodule source baseline.
_dsh_src="$_repo_root/vendor/dsh/apps/cli/src/bin.ts"
dsh() {
  if [ -f "$_dsh_src" ]; then
    (cd "$_repo_root" && node --import tsx/esm "$_dsh_src" "$@")
  else
    echo "tools/dev/env.sh: pinned DSH submodule not initialized at $_dsh_src" >&2
    echo "  run: git submodule update --init --recursive" >&2
    echo "  do not fall back to the global dsh; use 'command dsh' only when you mean the daily install" >&2
    return 1
  fi
}

echo "tools/dev/env.sh: DSH_HOME=${DSH_HOME}"
echo "tools/dev/env.sh: dsh -> pinned vendor/dsh submodule (daily global: command dsh)"

# Commit plane: local pre-commit gate.
if git -C "$_repo_root" config core.hooksPath tools/dev/hooks 2>/dev/null; then
  echo "tools/dev/env.sh: core.hooksPath=tools/dev/hooks"
else
  echo "tools/dev/env.sh: could not set core.hooksPath; run pnpm verify + pnpm test before commit" >&2
fi
