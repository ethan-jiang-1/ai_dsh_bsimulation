#!/usr/bin/env bash
# tools/dev/gui.sh — one command to start (or reuse) the isolated dev Web GUI.
#
# This is the dev wrapper around the same install and start path a user runs:
#   install: dsh plugin --profile bizsim add link:<repo>/packages/bizsim-pack
#            (the documented dev link install; the product user installs a
#             tarball or a registry version)
#   start:   dsh --profile bizsim --port <n> --no-open
#            (the built CLI from the pinned tree when present, else the tsx
#             source CLI; BSIM_WORKSPACE is set)
# It only differs on the documented dev points: DSH_HOME is the isolated dev
# home, the CLI is the pinned vendor source, and the pack is a link. Dev-only
# overlays are opt-in and are never product evidence.
#
# Reuse-first: a healthy server recorded in runtime/gui.state (pid + token URL)
# is returned as-is, so the launcher never starts a second host on the dev home
# and the token URL stays stable. A cold start picks the first free port from
# 3132, waits for the token URL, records the state, and prints it. It never
# binds 3080 and never writes the global home.
#
# Usage:
#   pnpm dev:gui [start|status|stop|restart] [options]
#     --port <n>         preferred port (default 3132, then upward to 3162)
#     --workspace <dir>  BizSim workspace (default: runtime/default-bsim-workspace)
#     --e2e              use the disposable E2E sandbox: separate DSH home,
#                        workspace and GUI state under runtime/workspaces/e2e-sandbox/
#     --overlays         add the two dev-only overlays (fullaccess, openrouter)
#     --inspector        mount dev-only DSH inspector-profile overlay (DevTools + Session Inspector + Statistics)
#     --source           force the tsx source CLI even when the built CLI exists
#     --dsh-bin <path>   use an installed dsh for profile/install/launch (fresh clone without vendor dist)
#     --permission-mode <m>  host file policy: read-only|workspace-write|danger-full-access|auto-approval
#                        (default: runtime/dev-permission-mode if present, else workspace-write)
#     --check            print launch readiness; do not start
#     --no-reuse         start a fresh server even if the recorded one is healthy
#     --reap-ghosts      terminate verified same-home ghost session.lock holders before start/stop
#     --verify           curl the page and /bizsim/workspace after start/reuse
#     --json             one JSON object on stdout (status/url/port/pid/workspace/mode)
#     -h, --help
#
# Environment seams (dev/test only; both default to the paths above):
#   BSIM_GUI_PROBE_DIR  directory the caller-reach probe writes one file into (default $HOME)
#   BSIM_GUI_STATE      recorded state file (default runtime/gui.state)
set -u

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
explicit_state="${BSIM_GUI_STATE:-}"
STATE="${explicit_state:-$ROOT/runtime/gui.state}"
PERMISSION_FILE="$ROOT/runtime/dev-permission-mode"
if [ "$STATE" = "$ROOT/runtime/gui.state" ]; then
  LOG="$ROOT/runtime/gui.log"
elif [ "${STATE%.state}" != "$STATE" ]; then
  LOG="${STATE%.state}.log"
else
  LOG="${STATE}.log"
fi
DEFAULT_PORT=3132
MAX_PORT=3162
PACK="$ROOT/packages/bizsim-pack"

action=start
port=""
workspace="$ROOT/runtime/default-bsim-workspace"
workspace_set=0
reuse=1
reap_ghosts=0
verify=0
json=0
overlays=0
inspector=0
permission_mode=""
permission_mode_set=0
force_source=0
cli_mode=""
dsh_bin=""
e2e=0
WEB_DIST="${BSIM_WEB_DIST:-$ROOT/vendor/dsh/apps/web/dist/index.html}"
INSPECTOR_PATCH="${BSIM_INSPECTOR_PATCH:-$ROOT/vendor/dsh/packages/experimental/inspector-profile/cordis.patch.yml}"
DEV_INSTANCE="$ROOT/tools/dev/lib/dev-instance.ts"

say() { printf 'tools/dev/gui.sh: %s\n' "$*" >&2; }
die() { say "$*"; exit 1; }

usage() { sed -n '/^# Usage:/,/^#     -h, --help/p' "$0"; }

while [ $# -gt 0 ]; do
  case "$1" in
    start|status|stop|restart|check) action="$1"; shift ;;
    --status) action=status; shift ;;
    --stop) action=stop; shift ;;
    --restart) action=restart; shift ;;
    --check) action=check; shift ;;
    --port) [ $# -ge 2 ] || die "--port needs a value"; port="$2"; shift 2 ;;
    --workspace) [ $# -ge 2 ] || die "--workspace needs a value"; workspace="$2"; workspace_set=1; shift 2 ;;
    --e2e) e2e=1; shift ;;
    --overlays) overlays=1; shift ;;
    --inspector) inspector=1; shift ;;
    --source) force_source=1; shift ;;
    --dsh-bin) [ $# -ge 2 ] || die "--dsh-bin needs a value"; dsh_bin="$2"; shift 2 ;;
    --permission-mode) [ $# -ge 2 ] || die "--permission-mode needs a value"; permission_mode="$2"; permission_mode_set=1; shift 2 ;;
    --no-reuse) reuse=0; shift ;;
    --reap-ghosts) reap_ghosts=1; shift ;;
    --verify) verify=1; shift ;;
    --json) json=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) die "unknown argument: $1 (try --help)" ;;
  esac
done

if [ "$e2e" = "1" ]; then
  if [ "$workspace_set" = "0" ]; then
    workspace="$ROOT/runtime/workspaces/e2e-sandbox/e2e"
  fi
  if [ -z "$explicit_state" ]; then
    STATE="$ROOT/runtime/workspaces/e2e-sandbox/gui.state"
    LOG="$ROOT/runtime/workspaces/e2e-sandbox/gui.log"
  fi
fi

case "$port" in
  '') ;;
  *[!0-9]*) die "--port must be numeric" ;;
  *) [ "$port" -ge 1 ] && [ "$port" -le 65535 ] || die "--port must be 1-65535" ;;
esac
if [ "$port" = "3080" ]; then
  die "3080 is the global GUI; pick another port"
fi

if [ "$workspace_set" = "0" ]; then
  if [ "$action" = "start" ] || [ "$action" = "restart" ]; then
    mkdir -p "$workspace" || die "could not create default dev workspace: $workspace"
  fi
else
  case "$workspace" in
    *[![:space:]]*) ;;
    *) die "--workspace must not be empty" ;;
  esac
  case "$workspace" in
    /*) ;;
    *) workspace="$(CDPATH= cd -- "$workspace" 2>/dev/null && pwd)" || die "workspace not found: $workspace" ;;
  esac
  [ -d "$workspace" ] || die "workspace is not a directory: $workspace"
fi

resolve_path_bin() {
  local name="$1" dir candidate old_ifs="$IFS" had_noglob=0
  case "$-" in *f*) had_noglob=1 ;; esac
  set -f
  IFS=:
  for dir in ${PATH:-}; do
    [ -n "$dir" ] || continue
    candidate="$dir/$name"
    case "$candidate" in
      "$ROOT"/*) continue ;;
    esac
    if [ -f "$candidate" ] && [ -x "$candidate" ]; then
      IFS="$old_ifs"
      [ "$had_noglob" = "1" ] || set +f
      printf '%s' "$candidate"
      return 0
    fi
  done
  IFS="$old_ifs"
  [ "$had_noglob" = "1" ] || set +f
  return 1
}

if [ -n "$dsh_bin" ]; then
  case "$dsh_bin" in
    /*) ;;
    *)
      resolved_bin="$(resolve_path_bin "$dsh_bin")" || die "--dsh-bin not found: $dsh_bin"
      dsh_bin="$resolved_bin"
      unset resolved_bin
      ;;
  esac
  [ -x "$dsh_bin" ] || die "--dsh-bin is not executable: $dsh_bin"
fi
if [ "$force_source" = "1" ] && [ -n "$dsh_bin" ]; then
  die "--source and --dsh-bin are mutually exclusive"
fi

[ -f "$ROOT/tools/dev/env.sh" ] || die "missing tools/dev/env.sh"
[ -f "$DEV_INSTANCE" ] || die "missing tools/dev/lib/dev-instance.ts"
command -v node >/dev/null 2>&1 || die "node is required"
command -v pnpm >/dev/null 2>&1 || die "pnpm is required"
command -v curl >/dev/null 2>&1 || die "curl is required"

# Data plane: the isolated dev home. Code plane: pnpm's pinned source CLI.
# shellcheck source=tools/dev/env.sh
. "$ROOT/tools/dev/env.sh" >/dev/null 2>&1 || die "tools/dev/env.sh failed; see tools/dev/README.md"
mkdir -p "$ROOT/runtime" "$(dirname "$STATE")" "$(dirname "$LOG")"

# E2E tests own a disposable world: a separate DSH home, workspace, state and
# log under runtime/workspaces/e2e-sandbox/. The normal dev home and default
# workspace stay untouched. The marker-guarded cleanup is
# `pnpm runtime:clean -- --e2e-sandbox --apply`.
if [ "$e2e" = "1" ]; then
  node --input-type=module -e '
    import path from "node:path";
    import { pathToFileURL } from "node:url";
    const root = process.argv[1];
    const { ensureE2eSandbox } = await import(pathToFileURL(path.join(root, "tools/dev/lib/e2e-sandbox.ts")).href);
    ensureE2eSandbox(root);
  ' "$ROOT" >/dev/null || die "could not create the E2E sandbox; see tools/dev/README.md"
  export DSH_HOME="$ROOT/runtime/workspaces/e2e-sandbox/home"
  mkdir -p "$DSH_HOME"
  if [ -f "$ROOT/runtime/harness-home/.credentials.yaml" ] && [ ! -f "$DSH_HOME/.credentials.yaml" ]; then
    export BSIM_CREDENTIALS_HOME="$ROOT/runtime/harness-home"
  fi
fi

canonical_dir() {
  node -e '
    const fs = require("node:fs");
    const path = require("node:path");
    const raw = process.argv[1];
    if (!raw || raw.trim() === "") process.exit(1);
    const resolved = path.resolve(raw);
    try { process.stdout.write(fs.realpathSync(resolved)); }
    catch { process.stdout.write(resolved); }
  ' "$1" 2>/dev/null
}

validate_workspace() {
  local raw="$1" out=""
  if [ -f "$PACK/src/lib/workspace.ts" ]; then
    out="$(node --input-type=module -e '
      import path from "node:path";
      import { pathToFileURL } from "node:url";
      const [rawPath, packRoot, home] = process.argv.slice(1);
      const { assertWorkspace } = await import(pathToFileURL(path.join(packRoot, "src/lib/workspace.ts")).href);
      try {
        process.stdout.write(assertWorkspace(path.resolve(rawPath), { packRoot, home }));
      } catch (error) {
        process.stderr.write(`tools/dev/gui.sh: ${error.message}\n`);
        process.exit(1);
      }
    ' "$raw" "$PACK" "$DSH_HOME")" || return 1
    printf '%s' "$out"
    return 0
  fi
  out="$(node -e '
    const fs = require("node:fs");
    const path = require("node:path");
    const rawPath = process.argv[1];
    const resolved = fs.realpathSync(path.resolve(rawPath));
    if (fs.existsSync(path.join(resolved, "state.json"))) {
      process.stderr.write(`tools/dev/gui.sh: workspace ${rawPath} is a run bundle, not a project directory\n`);
      process.exit(1);
    }
    if (fs.existsSync(path.join(resolved, ".bizsim.json")) && !fs.existsSync(path.join(resolved, "runs", ".bizsim.json"))) {
      process.stderr.write(`tools/dev/gui.sh: workspace ${rawPath} is a run set, not a project directory\n`);
      process.exit(1);
    }
    process.stdout.write(resolved);
  ' "$raw")" || return 1
  printf '%s' "$out"
}

if [ "$workspace_set" = "1" ] || { [ -d "$workspace" ] && [ "$action" != "status" ] && [ "$action" != "stop" ]; }; then
  workspace="$(validate_workspace "$workspace")" || exit 1
fi

# The host's DSH file policy is a launch decision, not a per-command one. It is
# explicit here because this machine's outer sandbox cannot host seatbelt: the
# default workspace-write would fail on every bash call and ask the user to
# escalate. Precedence: --permission-mode > runtime/dev-permission-mode (local,
# gitignored) > workspace-write.
if [ -z "$permission_mode" ] && [ -f "$PERMISSION_FILE" ]; then
  permission_mode="$(sed -n '1{s/[[:space:]]//g;p;q;}' "$PERMISSION_FILE")"
fi
permission_mode="${permission_mode:-workspace-write}"
case "$permission_mode" in
  read-only|workspace-write|danger-full-access|auto-approval) ;;
  *) die "--permission-mode must be read-only|workspace-write|danger-full-access|auto-approval (got: $permission_mode)" ;;
esac
export DSH_PERMISSION_MODE="$permission_mode"

# The host is spawned by this shell, and a macOS sandbox profile crosses fork/exec
# even through `detached: true`: a confined caller hands its own profile to the
# host. The mode can then only ever mean "DSH adds no confinement" — it cannot
# widen what the caller already had. Probe the caller once, only for the actions
# that start or describe a launch, and name the reach instead of reporting the
# request as delivered (BUG-331).
permission_effective=""
caller_sandbox=""
probe_caller_reach() {
  local dir="${BSIM_GUI_PROBE_DIR:-${HOME:-}}" probe_state=""
  if [ "${BSIM_GUI_CALLER_SANDBOX:-}" = "1" ]; then
    caller_sandbox="caller-sandbox"
    permission_effective="$caller_sandbox"
    return 0
  fi
  if [ -z "${BSIM_GUI_CALLER_SANDBOX:-}" ] && [ "$(uname -s 2>/dev/null || true)" = "Darwin" ] && command -v sandbox-exec >/dev/null 2>&1; then
    sandbox-exec -p '(version 1)(allow default)' /bin/echo ok >/dev/null 2>&1
    if [ "$?" = "71" ]; then
      caller_sandbox="caller-sandbox"
      permission_effective="$caller_sandbox"
      return 0
    fi
  fi
  if [ -z "$dir" ] || [ ! -d "$dir" ]; then
    permission_effective="unknown"
    return 0
  fi
  probe_state="$(node -e '
    const fs = require("node:fs");
    const path = require("node:path");
    const dir = process.argv[1];
    const file = path.join(dir, `.bsim-gui-probe.${process.pid}.${Math.random().toString(36).slice(2)}`);
    try {
      const fd = fs.openSync(file, "wx", 0o600);
      fs.closeSync(fd);
      try { fs.unlinkSync(file); } catch {}
      process.stdout.write("writable");
    } catch (error) {
      if (error && error.code === "EPERM") {
        process.stdout.write("sandbox");
        process.exit(0);
      }
      if (error && error.code === "EROFS") {
        process.stdout.write("readonly");
        process.exit(0);
      }
      if (error && error.code === "EACCES") {
        try {
          const stat = fs.statSync(dir);
          const uid = typeof process.getuid === "function" ? process.getuid() : -1;
          const gid = typeof process.getgid === "function" ? process.getgid() : -1;
          const groups = typeof process.getgroups === "function" ? process.getgroups() : [];
          const inGroup = gid === stat.gid || groups.includes(stat.gid);
          const ownerNoWrite = uid === stat.uid && (stat.mode & 0o200) === 0;
          const groupNoWrite = uid !== stat.uid && inGroup && (stat.mode & 0o020) === 0;
          const otherNoWrite = uid !== stat.uid && !inGroup && (stat.mode & 0o002) === 0;
          if (ownerNoWrite || groupNoWrite || otherNoWrite) {
            process.stdout.write("readonly");
            process.exit(0);
          }
          process.stdout.write("sandbox");
          process.exit(0);
        } catch {
          process.stdout.write("unknown");
          process.exit(0);
        }
      }
      process.stdout.write("unknown");
    }
  ' "$dir" 2>/dev/null || printf 'unknown')"
  case "$probe_state" in
    writable)
      permission_effective="$permission_mode"
      ;;
    sandbox)
      caller_sandbox="caller-sandbox"
      permission_effective="$caller_sandbox"
      ;;
    *)
      permission_effective="unknown"
      ;;
  esac
}
case "$action" in
  start|restart|check) probe_caller_reach ;;
esac

# A recorded host is described by its own state, never by this shell's probe: an
# unconfined terminal can serve a GUI this shell could not have started. A record
# without the field says nothing rather than guessing.
adopt_recorded_effective() {
  caller_sandbox=""
  permission_effective=""
  if [ -n "${GUI_PERMISSION_EFFECTIVE:-}" ]; then
    permission_effective="$GUI_PERMISSION_EFFECTIVE"
    if [ "$permission_effective" = "caller-sandbox" ]; then
      caller_sandbox="caller-sandbox"
    fi
  fi
}

read_state() {
  local rc=0
  GUI_PID=""
  GUI_PORT=""
  GUI_URL=""
  GUI_WORKSPACE=""
  GUI_MODE=""
  GUI_PERMISSION=""
  GUI_PERMISSION_EFFECTIVE=""
  GUI_INSPECTOR=""
  GUI_OVERLAYS=""
  GUI_DSH_BIN=""
  GUI_STARTED=""
  GUI_GROUP=""
  [ -f "$STATE" ] || return 1
  set +u
  # shellcheck disable=SC1090
  . "$STATE" 2>/dev/null || rc=$?
  set -u
  [ "$rc" -eq 0 ] || return 1
  [ -n "${GUI_PID:-}" ] && [ -n "${GUI_URL:-}" ] && [ -n "${GUI_PORT:-}" ]
}

url_port_matches() {
  local url="$1" expected_port="$2" found=""
  found="$(printf '%s' "$url" | sed -n 's#^http://127\.0\.0\.1:\([0-9][0-9]*\)/.*#\1#p')"
  [ -n "$found" ] && [ "$found" = "$expected_port" ]
}

PID_PORT_OWNED=0
PID_PORT_SAFE_TO_SIGNAL=0
PID_PORT_REASON=""
PID_PORT_ATTRIBUTED_PIDS=""

pid_owns_port() {
  local target_pid="$1" target_port="$2" out="" rc=0
  PID_PORT_OWNED=0
  PID_PORT_SAFE_TO_SIGNAL=0
  PID_PORT_REASON=""
  PID_PORT_ATTRIBUTED_PIDS=""
  out="$(node "$DEV_INSTANCE" check-port \
    --pid "$target_pid" \
    --port "$target_port" \
    --home "$DSH_HOME" \
    --repo-root "$ROOT" \
    --url "${GUI_URL:-}" \
    --flat 2>/dev/null)" || rc=$?
  if [ -n "$out" ]; then
    IFS='|' read -r PID_PORT_OWNED PID_PORT_SAFE_TO_SIGNAL PID_PORT_REASON PID_PORT_ATTRIBUTED_PIDS <<<"$out"
  fi
  [ "$PID_PORT_OWNED" = "1" ] && [ "$rc" -eq 0 ]
}

check_ghost_locks() {
  local args=(check-locks --home "$DSH_HOME" --state "$STATE" --repo-root "$ROOT")
  local out="" rc=0
  if [ "$reap_ghosts" = "1" ]; then
    args+=(--reap)
  fi
  out="$(node "$DEV_INSTANCE" "${args[@]}" 2>&1)" || rc=$?
  if [ "$rc" -eq 0 ]; then
    node -e '
      let data = {};
      try { data = JSON.parse(process.argv[1]); } catch { process.exit(1); }
      if (Array.isArray(data.reaped) && data.reaped.length > 0) {
        const pids = data.reaped.map((r) => `${r.pid}(${r.signal})`).join(", ");
        process.stderr.write(`tools/dev/gui.sh: reaped ghost session.lock holder(s): ${pids}\n`);
      }
      if (Array.isArray(data.refused) && data.refused.length > 0) {
        for (const r of data.refused) {
          process.stderr.write(`tools/dev/gui.sh: refused to reap pid ${r.pid}: ${r.reason}\n`);
        }
      }
      if (data.degraded && Array.isArray(data.degradedReasons) && data.degradedReasons.length > 0) {
        process.stderr.write(`tools/dev/gui.sh: warning: lock/process scan degraded (${data.degradedReasons.join(", ")})\n`);
      }
    ' "$out" || true
    return 0
  fi
  if [ "$rc" -eq 3 ]; then
    node -e '
      let data = {};
      try { data = JSON.parse(process.argv[1]); } catch { process.exit(1); }
      const conflicts = data.locks?.conflicts ?? data.remainingContention ?? [];
      process.stderr.write("tools/dev/gui.sh: refusing to start: active ghost session.lock holder(s) in isolated DSH_HOME\n");
      for (const c of conflicts) {
        const holders = (c.holders ?? []).map((h) => `pid=${h.pid} cmd=${h.command} ports=${(h.ports ?? []).join(",") || "none"}`).join("; ");
        process.stderr.write(`  - ${c.path} -> ${holders}\n`);
      }
      process.stderr.write("tools/dev/gui.sh: re-run with --reap-ghosts or stop the listed PID(s) first\n");
    ' "$out" || say "ghost session.lock contention detected (exit $rc)"
    return 1
  fi
  say "lock inspection failed ($rc): $out"
  return 1
}

healthy() {
  local jar rc
  url_port_matches "$GUI_URL" "$GUI_PORT" || return 1
  pid_owns_port "$GUI_PID" "$GUI_PORT" || return 1
  jar="$(mktemp "${TMPDIR:-/tmp}/bsim-gui.XXXXXX")" || return 1
  curl -fsSL --max-time 6 -c "$jar" -b "$jar" -o /dev/null "$GUI_URL" 2>/dev/null
  rc=$?
  rm -f "$jar"
  return "$rc"
}

port_free() {
  node -e 'const net=require("node:net");const s=net.createServer();s.once("error",()=>process.exit(1));s.listen(Number(process.argv[1]),"127.0.0.1",()=>s.close(()=>process.exit(0)));' "$1" >/dev/null 2>&1
}

find_port() {
  local p="${1:-$DEFAULT_PORT}"
  while [ "$p" -le "$MAX_PORT" ]; do
    if [ "$p" != "3080" ] && port_free "$p"; then printf '%s' "$p"; return 0; fi
    p=$((p + 1))
  done
  return 1
}

# The profile is the install target a user has. Only a missing profile or a
# missing/broken link install runs the install command; a ready one is skipped.
profile_ready() {
  node -e '
    const fs = require("node:fs");
    const [pkgFile, linkPath, wantPath] = process.argv.slice(1);
    const pkg = JSON.parse(fs.readFileSync(pkgFile, "utf8"));
    const bundles = (pkg.dsh && pkg.dsh.profile && pkg.dsh.profile.bundles) || [];
    if (!bundles.includes("dsh-bizsim-pack")) process.exit(1);
    if (fs.realpathSync(linkPath) !== fs.realpathSync(wantPath)) process.exit(1);
  ' "$DSH_HOME/profiles/bizsim/package.json" "$DSH_HOME/profiles/bizsim/node_modules/dsh-bizsim-pack" "$PACK" 2>/dev/null
}

run_dsh() {
  if [ -n "$dsh_bin" ]; then
    ( cd "$ROOT" && "$dsh_bin" "$@" ) >>"$LOG" 2>&1
  else
    ( cd "$ROOT" && pnpm -s dsh "$@" ) >>"$LOG" 2>&1
  fi
}

check_ready() {
  local profile="$DSH_HOME/profiles/bizsim" launch=0 vendor="$ROOT/vendor/dsh/apps/cli/src/bin.ts"
  printf 'DSH_HOME=%s\n' "$DSH_HOME"
  printf 'permission: %s\n' "$permission_mode"
  if [ -n "$caller_sandbox" ]; then
    printf 'permission-effective: %s (the host inherits this shell'"'"'s sandbox and can only write where this shell can)\n' "$permission_effective"
  elif [ "$permission_effective" = "unknown" ]; then
    printf 'permission-effective: unknown (no writable probe directory to measure the caller)\n'
  fi
  if [ -f "$vendor" ]; then
    printf 'vendor: present\n'
  else
    printf 'vendor: missing (git submodule update --init --recursive)\n'
  fi
  if [ -f "$profile/package.json" ] && profile_ready; then
    printf 'profile: bizsim (pack layer present)\n'
  elif [ -f "$profile/package.json" ]; then
    printf 'profile: bizsim (pack layer missing; start installs it)\n'
  else
    printf 'profile: missing (start creates it)\n'
  fi
  if [ -f "$WEB_DIST" ]; then
    printf 'web dist: present (%s)\n' "$WEB_DIST"
    launch=1
  else
    printf 'web dist: missing (%s)\n' "$WEB_DIST"
  fi
  if [ -n "$dsh_bin" ]; then
    printf 'external dsh: %s\n' "$dsh_bin"
    launch=1
  fi
  if [ "$inspector" = "1" ]; then
    if [ -f "$INSPECTOR_PATCH" ]; then
      printf 'inspector: enabled (%s)\n' "$INSPECTOR_PATCH"
    else
      printf 'inspector: missing (%s)\n' "$INSPECTOR_PATCH"
      printf 'launch: blocked; inspector-profile patch is missing (run git submodule update --init --recursive)\n'
      return 1
    fi
  fi
  if [ -z "$dsh_bin" ] && [ ! -f "$vendor" ]; then
    printf 'launch: blocked; vendor/dsh is not initialized (git submodule update --init --recursive) or use --dsh-bin <installed-dsh>\n'
    return 1
  fi
  if [ "$launch" = "0" ]; then
    printf 'launch: blocked; use --dsh-bin <installed-dsh> or build the vendor Web frontend\n'
    return 1
  fi
  printf 'launch: ready\n'
}

ensure_pack_lib() {
  [ -f "$ROOT/tools/build/pack.ts" ] && [ -f "$PACK/src/index.ts" ] || return 0
  if [ -f "$PACK/lib/index.js" ] && [ -f "$PACK/lib/bsim-cli.js" ] && [ -f "$PACK/lib/client.js" ]; then
    return 0
  fi
  say "building packages/bizsim-pack/lib/ (pnpm build:pack)"
  ( cd "$ROOT" && pnpm -s build:pack ) >>"$LOG" 2>&1 || die "pnpm build:pack failed; see $LOG"
}

ensure_install() {
  local profile="$DSH_HOME/profiles/bizsim"
  mkdir -p "$ROOT/runtime" "$(dirname "$LOG")"
  ensure_pack_lib
  if [ ! -f "$profile/package.json" ]; then
    say "profile bizsim missing; creating it from the web template"
    run_dsh --profile bizsim --from-default-profile web --dump-config || die "profile creation failed; see $LOG"
  fi
  if profile_ready; then return 0; fi
  say "installing the pack into the profile: dsh plugin --profile bizsim add link:packages/bizsim-pack"
  run_dsh plugin --profile bizsim add "link:$PACK" || die "pack install failed; see $LOG"
  profile_ready || die "pack is not a profile layer after install; see $LOG"
}

emit() {
  local status="$1" url="$2" p="$3" pid="$4" perm="${5:-${GUI_PERMISSION:-$permission_mode}}"
  perm="${perm:-workspace-write}"
  if [ "$json" = "1" ]; then
    GUI_STATUS="$status" GUI_URL_VALUE="$url" GUI_PORT_VALUE="$p" GUI_PID_VALUE="$pid" GUI_WORKSPACE_VALUE="$workspace" GUI_MODE_VALUE="${cli_mode:-source}" GUI_PERMISSION_VALUE="$perm" GUI_EFFECTIVE_PRESENT="${permission_effective:+1}" GUI_PERMISSION_EFFECTIVE_VALUE="$permission_effective" GUI_INSPECTOR_VALUE="${GUI_INSPECTOR:-0}" GUI_OVERLAYS_VALUE="${GUI_OVERLAYS:-0}" node -e '
      const o = {
        status: process.env.GUI_STATUS,
        url: process.env.GUI_URL_VALUE,
        port: Number(process.env.GUI_PORT_VALUE),
        pid: Number(process.env.GUI_PID_VALUE),
        workspace: process.env.GUI_WORKSPACE_VALUE,
        mode: process.env.GUI_MODE_VALUE,
        permission: process.env.GUI_PERMISSION_VALUE,
      };
      if (process.env.GUI_EFFECTIVE_PRESENT) o.permissionEffective = process.env.GUI_PERMISSION_EFFECTIVE_VALUE;
      if (process.env.GUI_INSPECTOR_VALUE === "1") o.inspector = true;
      if (process.env.GUI_OVERLAYS_VALUE === "1") o.overlays = true;
      process.stdout.write(JSON.stringify(o) + "\n");
    '
    return 0
  fi
  printf 'dev GUI (%s): %s\n' "$status" "$url"
  printf '  pid %s  port %s  mode %s  permission %s  workspace %s\n' "$pid" "$p" "${cli_mode:-source}" "$perm" "$workspace"
  if [ -n "$permission_effective" ] && [ "$permission_effective" != "$perm" ]; then
    printf '  permission-effective %s (the host can only write where the shell that started it can)\n' "$permission_effective"
  fi
  printf '  state %s\n' "$STATE"
}

verify_gui() {
  local url="$1" expected_ws="${2:-$workspace}" base jar page ws
  base="${url%%\?*}"
  jar="$(mktemp "${TMPDIR:-/tmp}/bsim-gui.XXXXXX")" || return 1
  page="$(curl -sSL --max-time 10 -c "$jar" -b "$jar" -o /dev/null -w '%{http_code}' "$url" 2>/dev/null)"
  ws="$(curl -sSL --max-time 10 -c "$jar" -b "$jar" "${base}bizsim/workspace" 2>/dev/null)"
  rm -f "$jar"
  [ "$page" = "200" ] || { say "verify failed: page returned HTTP ${page:-000}"; return 1; }
  if ! node -e '
    const fs = require("node:fs");
    const path = require("node:path");
    const [raw, want] = process.argv.slice(1);
    const body = JSON.parse(raw);
    if (!body || typeof body.workspace !== "string" || body.workspace.trim() === "") process.exit(1);
    const norm = (p) => {
      const r = path.resolve(p);
      try { return fs.realpathSync(r); } catch { return r; }
    };
    if (want && norm(body.workspace) !== norm(want)) process.exit(2);
  ' "$ws" "$expected_ws" 2>/dev/null; then
    say "verify failed: /bizsim/workspace did not match requested workspace ($expected_ws)"
    return 1
  fi
  say "verify: page 200; /bizsim/workspace ok"
  return 0
}

start_server() {
  local p="$port" url="" pid i alive_fail recorded_ws="" target_ws="" replaced_reason=0
  if [ -z "$p" ]; then p="$DEFAULT_PORT"; fi

  if read_state; then
    if [ -n "${GUI_WORKSPACE:-}" ]; then
      recorded_ws="$(canonical_dir "$GUI_WORKSPACE" || printf '%s' "$GUI_WORKSPACE")"
    fi
    if [ "$reuse" = "1" ] && { [ -z "$port" ] || [ "$GUI_PORT" = "$port" ]; }; then
      if [ "$workspace_set" = "0" ] && [ -n "$recorded_ws" ]; then
        target_ws="$recorded_ws"
      else
        target_ws="$(canonical_dir "$workspace" || printf '%s' "$workspace")"
      fi
      if [ -n "$recorded_ws" ] && [ "$recorded_ws" = "$target_ws" ] && healthy; then
        if [ "$force_source" = "1" ] && [ "${GUI_MODE:-source}" != "source" ]; then
          say "recorded GUI uses the ${GUI_MODE:-built} CLI; --source starts a tsx server"
          replaced_reason=1
        elif [ -n "$dsh_bin" ] && { [ "${GUI_MODE:-source}" != "external" ] || { [ -n "${GUI_DSH_BIN:-}" ] && [ "$dsh_bin" != "$GUI_DSH_BIN" ]; }; }; then
          say "recorded GUI uses ${GUI_MODE:-source} CLI (${GUI_DSH_BIN:-builtin}); --dsh-bin $dsh_bin starts a new server"
          replaced_reason=1
        elif [ "$inspector" != "${GUI_INSPECTOR:-0}" ]; then
          if [ "$inspector" = "1" ]; then
            say "recorded GUI lacks --inspector; starting a new server with inspector-profile"
          else
            say "recorded GUI has --inspector; starting a clean server without inspector-profile"
          fi
          replaced_reason=1
        elif [ "$overlays" != "${GUI_OVERLAYS:-0}" ]; then
          if [ "$overlays" = "1" ]; then
            say "recorded GUI lacks --overlays; starting a new server with dev overlays"
          else
            say "recorded GUI has --overlays; starting a clean server without dev overlays"
          fi
          replaced_reason=1
        elif [ "$permission_mode_set" = "1" ] && [ "$permission_mode" != "${GUI_PERMISSION:-}" ]; then
          say "recorded GUI uses permission ${GUI_PERMISSION:-unknown}; --permission-mode $permission_mode starts a new server"
          replaced_reason=1
        else
          workspace="$recorded_ws"
          if [ "$verify" = "1" ]; then verify_gui "$GUI_URL" "$target_ws" || return 1; fi
          cli_mode="${GUI_MODE:-source}"
          adopt_recorded_effective
          emit reused "$GUI_URL" "$GUI_PORT" "$GUI_PID" "${GUI_PERMISSION:-$permission_mode}"
          return 0
        fi
      fi
      if [ "$replaced_reason" = "0" ]; then
        if [ -n "$recorded_ws" ] && [ "$recorded_ws" != "$target_ws" ]; then
          say "recorded GUI points at $recorded_ws; stopping previous host before starting for $target_ws"
        else
          say "recorded GUI pid $GUI_PID is not answering; starting a new server"
        fi
      fi
    fi
    if pid_owns_port "$GUI_PID" "$GUI_PORT"; then
      stop_gui
    fi
  fi

  if [ "$inspector" = "1" ] && [ ! -f "$INSPECTOR_PATCH" ]; then
    die "inspector-profile patch missing: $INSPECTOR_PATCH"
  fi
  if [ -z "$dsh_bin" ] && [ ! -f "$ROOT/vendor/dsh/apps/cli/src/bin.ts" ]; then
    die "vendor/dsh is not initialized (git submodule update --init --recursive), or pass --dsh-bin <installed-dsh>"
  fi
  check_ghost_locks || exit 1
  p="$(find_port "$p")" || die "no free port between $DEFAULT_PORT and $MAX_PORT"
  if [ -n "$caller_sandbox" ]; then
    say "warning: this shell is sandboxed, so the host inherits it: the host can only write where this shell can"
    say "         start the launcher from a non-sandboxed terminal for the requested reach"
  fi
  if [ ! -f "$WEB_DIST" ] && [ -z "$dsh_bin" ]; then
    say "vendor Web dist is missing: $WEB_DIST"
    say "use an installed dsh: bash tools/dev/gui.sh --dsh-bin \"$(resolve_path_bin dsh || printf /path/to/dsh)\""
    say "or build it once: bash tools/dev/vendor-build.sh --clean (known blocker on some toolchains)"
    if [ "$verify" = "1" ]; then die "refusing --verify without a Web page"; fi
  fi
  if [ -n "$dsh_bin" ]; then
    cli_mode=external
  elif [ "$force_source" = "1" ]; then
    cli_mode=source
  elif [ -f "$ROOT/vendor/dsh/apps/cli/lib/bin.js" ]; then
    cli_mode=built
  else
    cli_mode=source
    say "built CLI missing; using the tsx fallback (~4s). Run: bash tools/dev/vendor-build.sh --clean"
  fi
  : >"$LOG"
  say "starting dsh --profile bizsim --port $p ($cli_mode CLI, workspace $workspace)"

  pid="$(node -e '
    const { spawn } = require("node:child_process");
    const fs = require("node:fs");
    const path = require("node:path");
    const [root, log, port, workspace, overlays, inspector, inspectorPatch, mode, dshBin] = process.argv.slice(1);
    const common = ["--profile", "bizsim"];
    if (overlays === "1") {
      common.push("--patch", "tools/dev/overlays/dev-fullaccess.yml", "--patch", "tools/dev/overlays/dev-openrouter.yml");
    }
    if (inspector === "1") {
      common.push("--patch", inspectorPatch);
    }
    common.push("--port", port, "--no-open");
    const built = path.join(root, "vendor/dsh/apps/cli/lib/bin.js");
    const external = mode === "external";
    const useBuilt = !external && mode === "built" && fs.existsSync(built);
    const command = external ? dshBin : useBuilt ? process.execPath : "pnpm";
    const args = external ? common : useBuilt ? [built, ...common] : ["-s", "dsh", ...common];
    const out = fs.openSync(log, "a");
    const child = spawn(command, args, {
      cwd: root,
      detached: true,
      stdio: ["ignore", out, out],
      env: { ...process.env, BSIM_WORKSPACE: workspace },
    });
    child.unref();
    process.stdout.write(String(child.pid));
  ' "$ROOT" "$LOG" "$p" "$workspace" "$overlays" "$inspector" "$INSPECTOR_PATCH" "$cli_mode" "$dsh_bin" 2>/dev/null)" || die "could not spawn the dev GUI"

  i=0
  alive_fail=0
  while [ "$i" -lt 600 ]; do
    url="$(grep -o "http://127\.0\.0\.1:${p}/?token=[A-Za-z0-9_-]*" "$LOG" 2>/dev/null | tail -1)"
    if [ -n "$url" ]; then break; fi
    if kill -0 "$pid" 2>/dev/null; then
      alive_fail=0
    else
      alive_fail=$((alive_fail + 1))
      if [ "$alive_fail" -ge 50 ]; then
        tail -n 20 "$LOG" >&2 2>/dev/null
        die "the dev GUI exited before printing its URL; see $LOG"
      fi
    fi
    sleep 0.1
    i=$((i + 1))
  done
  if [ -z "$url" ]; then
    kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null || true
    tail -n 20 "$LOG" >&2 2>/dev/null
    die "timed out waiting for the token URL (60s); see $LOG"
  fi

  mkdir -p "$(dirname "$STATE")"
  {
    printf 'GUI_PID=%s\n' "$pid"
    printf 'GUI_PORT=%s\n' "$p"
    printf 'GUI_URL=%q\n' "$url"
    printf 'GUI_WORKSPACE=%q\n' "$workspace"
    printf 'GUI_MODE=%s\n' "$cli_mode"
    printf 'GUI_PERMISSION=%s\n' "$permission_mode"
    printf 'GUI_PERMISSION_EFFECTIVE=%s\n' "$permission_effective"
    printf 'GUI_INSPECTOR=%s\n' "$inspector"
    printf 'GUI_OVERLAYS=%s\n' "$overlays"
    if [ -n "$dsh_bin" ]; then
      printf 'GUI_DSH_BIN=%q\n' "$dsh_bin"
    fi
    printf 'GUI_STARTED=%q\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
    printf 'GUI_GROUP=1\n'
  } >"$STATE.tmp"
  mv "$STATE.tmp" "$STATE"
  GUI_INSPECTOR="$inspector"
  GUI_OVERLAYS="$overlays"
  GUI_DSH_BIN="$dsh_bin"

  if [ "$verify" = "1" ]; then
    if ! verify_gui "$url" "$workspace"; then
      say "stopping newly started dev GUI pid $pid after verify failure"
      stop_gui
      return 1
    fi
  fi
  emit started "$url" "$p" "$pid" "$permission_mode"
}

status_gui() {
  if ! read_state; then
    say "no recorded dev GUI; run: pnpm dev:gui"
    return 1
  fi
  adopt_recorded_effective
  workspace="${GUI_WORKSPACE:-$workspace}"
  cli_mode="${GUI_MODE:-source}"
  if healthy; then
    emit running "$GUI_URL" "$GUI_PORT" "$GUI_PID"
    return 0
  fi
  say "recorded GUI pid $GUI_PID is not answering at $GUI_URL"
  emit unhealthy "$GUI_URL" "$GUI_PORT" "$GUI_PID"
  return 1
}

stop_gui() {
  local pid i extra_pid
  if ! read_state; then
    rm -f "$STATE"
    say "no recorded dev GUI"
    if [ "$reap_ghosts" = "1" ]; then
      check_ghost_locks || return 1
    fi
    return 0
  fi
  pid="$GUI_PID"
  if kill -0 "$pid" 2>/dev/null; then
    pid_owns_port "$pid" "$GUI_PORT" || true
    if [ "$PID_PORT_SAFE_TO_SIGNAL" != "1" ]; then
      if [ "$PID_PORT_OWNED" != "1" ]; then
        rm -f "$STATE"
      fi
      say "recorded pid $pid does not own port $GUI_PORT (${PID_PORT_REASON:-unverified}); refusing to signal unrelated process"
      return 0
    fi
    if [ "${GUI_GROUP:-0}" = "1" ]; then
      kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null
    else
      kill -TERM "$pid" 2>/dev/null
    fi
    for extra_pid in $PID_PORT_ATTRIBUTED_PIDS; do
      if [ "$extra_pid" != "$pid" ] && kill -0 "$extra_pid" 2>/dev/null; then
        kill -TERM "$extra_pid" 2>/dev/null || true
      fi
    done
    i=0
    while [ "$i" -lt 20 ] && kill -0 "$pid" 2>/dev/null; do sleep 0.25; i=$((i + 1)); done
    if kill -0 "$pid" 2>/dev/null; then
      if [ "${GUI_GROUP:-0}" = "1" ]; then
        kill -KILL -- "-$pid" 2>/dev/null || kill -KILL "$pid" 2>/dev/null
      else
        kill -KILL "$pid" 2>/dev/null
      fi
    fi
    for extra_pid in $PID_PORT_ATTRIBUTED_PIDS; do
      if [ "$extra_pid" != "$pid" ] && kill -0 "$extra_pid" 2>/dev/null; then
        kill -KILL "$extra_pid" 2>/dev/null || true
      fi
    done
  fi
  rm -f "$STATE"
  say "stopped dev GUI pid $pid"
  if [ "$reap_ghosts" = "1" ]; then
    check_ghost_locks || return 1
  fi
}

case "$action" in
  start)
    ensure_install
    start_server
    ;;
  check)
    check_ready
    ;;
  status)
    status_gui
    ;;
  stop)
    stop_gui
    ;;
  restart)
    stop_gui
    ensure_install
    reuse=0
    start_server
    ;;
esac
