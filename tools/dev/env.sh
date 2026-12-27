#!/usr/bin/env bash
# tools/dev/env.sh — dual-home isolation + pinned DSH submodule baseline.
# Source this file in bash or zsh; do not execute it.
#
# Data plane: DSH_HOME is forced to this repo's runtime/harness-home.
# Code plane: bare `dsh` is intercepted to the pinned submodule source; `command dsh`
# is the explicit escape to the daily global install.

# Resolve script path in both bash (${BASH_SOURCE[0]}) and zsh (${(%):-%x}) without
# setting `set -u` on the caller's interactive shell.
_bsim_env_src="${BASH_SOURCE[0]:-${(%):-%x}}"
_repo_root="$(cd "$(dirname "$_bsim_env_src")/../.." && pwd)"
unset _bsim_env_src

# Data plane: unconditional override. A coding session may inherit the daily home,
# and a ${DSH_HOME:-...} default would silently keep it.
if [ -n "${DSH_HOME:-}" ] && [ "${DSH_HOME:-}" != "$_repo_root/runtime/harness-home" ]; then
  echo "tools/dev/env.sh: overriding DSH_HOME (${DSH_HOME:-} -> runtime/harness-home)" >&2
fi
if [ -n "${BSIM_HOME:-}" ]; then
  echo "tools/dev/env.sh: unsetting BSIM_HOME (${BSIM_HOME:-}) so runtime/harness-home stays isolated" >&2
fi
unset BSIM_HOME
export DSH_HOME="$_repo_root/runtime/harness-home"
mkdir -p "$DSH_HOME"

# Project-level Node compile cache (default off only when unset or disabled).
if [ -z "${NODE_COMPILE_CACHE+x}" ] && [ -z "${NODE_DISABLE_COMPILE_CACHE:-}" ]; then
  _ncc_base="${XDG_CACHE_HOME:-}"
  if [ -z "$_ncc_base" ] && [ -n "${HOME:-}" ]; then _ncc_base="$HOME/.cache"; fi
  if [ -n "$_ncc_base" ]; then export NODE_COMPILE_CACHE="$_ncc_base/node-compile-cache"; fi
  unset _ncc_base
fi

# Local permission default (dev only). On this machine the outer sandbox cannot
# host a nested seatbelt, so the shipped workspace-write fails closed on every
# bash call and asks for escalation. The file is local + gitignored; the gates
# pin themselves back to workspace-write so product evidence is unchanged.
# See docs/engineering/dev-environment.md#permission-mode-of-the-dev-host.
if [ -f "$_repo_root/runtime/dev-permission-mode" ]; then
  DSH_PERMISSION_MODE="$(sed -n '1{s/[[:space:]]//g;p;q;}' "$_repo_root/runtime/dev-permission-mode")"
  export DSH_PERMISSION_MODE
  echo "tools/dev/env.sh: permission=${DSH_PERMISSION_MODE:-} (runtime/dev-permission-mode)"
fi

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

echo "tools/dev/env.sh: DSH_HOME=${DSH_HOME:-}"
echo "tools/dev/env.sh: NODE_COMPILE_CACHE=${NODE_COMPILE_CACHE:-<disabled>}"
echo "tools/dev/env.sh: dsh -> pinned vendor/dsh submodule (daily global: command dsh)"
echo "tools/dev/env.sh: boot credential inheritance=${BSIM_INHERIT_CREDENTIALS:-1} (set BSIM_INHERIT_CREDENTIALS=0 for air-gapped no-key tests)"

# Commit plane: local pre-commit gate.
if git -C "$_repo_root" config core.hooksPath tools/dev/hooks 2>/dev/null; then
  echo "tools/dev/env.sh: core.hooksPath=tools/dev/hooks"
else
  echo "tools/dev/env.sh: could not set core.hooksPath; run pnpm verify + pnpm test before commit" >&2
fi
