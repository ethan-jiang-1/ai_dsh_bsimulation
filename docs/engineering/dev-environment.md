# Dev environment isolation

> Read when: you are about to start any `dsh` process or probe.

The repo has **three DSH homes** and they are not interchangeable:

| Home | Path | Role |
|---|---|---|
| Dev home | `runtime/harness-home` | the operator's dev runs, smoke, and local Web GUI |
| Global daily home | `~/.dsh` | the user's daily DSH; **read-only** from this repo |
| E2E sandbox home | `runtime/workspaces/e2e-sandbox/home` | disposable home for manual E2E and probes; never operator data |

The global Web GUI is `http://127.0.0.1:3080`. It is out of bounds.

## E2E sandbox

Manual end-to-end work and `probes/e2e/*` use one disposable world under
`runtime/workspaces/e2e-sandbox/`: its own DSH home, its own workspace
`runtime/workspaces/e2e-sandbox/e2e` (new ad-hoc cases use the `e2e-` slug
prefix), fixture sources (`fixtures/`), and its own `gui.state` / `gui.log`, behind a `.bsim-e2e.json`
marker. The normal dev home and default workspace are never written by an E2E
run, so test sessions and run bundles do not appear in the operator's normal
GUI. Start it with:

```sh
pnpm dev:gui --e2e            # separate home/workspace/state; pass --workspace to override
```

Probes default to the sandbox home and workspace; pass `--dsh-home
runtime/harness-home` only when the observation needs an existing dev session.
The sandbox is never auto-deleted (cases and session logs are records, not
residue, T-018). The explicit removal command is:

```sh
pnpm runtime:clean -- --e2e-sandbox          # preview
pnpm runtime:clean -- --e2e-sandbox --apply  # remove the marked sandbox only
```

## Contract

1. **Force the dev home.** Source [`tools/dev/env.sh`](../../tools/dev/env.sh) before any
   `dsh`, probe, or Web run. It sets `DSH_HOME=$repo/runtime/harness-home` and
   intercepts bare `dsh` to the pinned `vendor/dsh` source. The only allowed
   override is the E2E sandbox home through `pnpm dev:gui --e2e` or the probes
   (see [E2E sandbox](#e2e-sandbox)); never point these at `~/.dsh`. It also sets
   a project-level `NODE_COMPILE_CACHE` default
   (`${XDG_CACHE_HOME:-$HOME/.cache}/node-compile-cache`) only when unset so
   existing overrides (including an explicit empty string) stay untouched; set
   `NODE_DISABLE_COMPILE_CACHE=1` to opt out (the hooks, `headless.sh`,
   `vendor-build.sh`, `run-silent.sh`, `bootstrap.ts`, and `lane-router.ts`
   apply the same unset-only default locally).
2. **Never write `~/.dsh`.** No profile edits, plugin installs, credential
   writes, settings changes, or symlinks into the global home. Read-only
   inspection is allowed; bootstrap reads of a credential are a one-way copy
   into the dev home, never a write back. The pack now performs that copy
   itself: on boot it fills the references the current home does not resolve
   from `$BSIM_CREDENTIALS_HOME` (default `~/.dsh/.credentials.yaml`) through
   `ctx.credentials.set` — missing only, references only, values never logged.
   `BSIM_INHERIT_CREDENTIALS=0` turns it off; a key exported in the launch
   environment prevents initial copy into an empty store, while once persisted in
   `$DSH_HOME/.credentials.yaml` (`0600`), DSH `credentials-local` resolves the
   `file` entry ahead of `process.env` until cleared in Settings or edited. A new home needs no hand copy and asks for no key.
3. **Do not touch 3080.** Do not start, stop, restart, rebind, or reconfigure the
   global GUI. Dev servers bind `127.0.0.1` on a non-3080 port and print their
   own token URL.
4. **Do not install globally.** No `pnpm add -g`, `npm install -g`, global
   `dsh plugin add`, or edits to the global `@deepseek-ai/dsh` installation.
   The plugin is loaded by the dev profile from `vendor/dsh` + the repo pack.
5. **Keep data local.** `runtime/` and product `runs/` are never tracked. Dev session logs,
   credentials, profiles, and tarballs stay under the repo.
6. **A global change needs explicit authorization.** If a task truly requires
   touching `~/.dsh` or 3080, stop and ask the user; do not do it
   autonomously.

## One-shot headless runs

`dsh --profile headless` composes `base` + the headless bundle. That bundle is
deliberately Host-free and does **not** mount `@deepseek-ai/dsh-credentials-local`,
so bare `dsh headless` reports `MISSING_CREDENTIAL` even when the Web Models page
has a key. Use the repo wrapper:

```sh
tools/dev/headless.sh "task"
```

It forces the isolated repo home (it never inherits a global `DSH_HOME`), mounts
the store into the headless profile patch idempotently, and runs the vendored
CLI. `tools/dev/lib/headless-store.ts` is tested by `tests/checks/dev/dev-headless.test.ts`.
Do not "fix" this by exporting the key or writing `~/.dsh`.

## What counts as interference

- a `dsh plugin` call without `DSH_HOME` pointing at the dev home;
- editing `~/.dsh/profiles/*` or `~/.dsh/.credentials.yaml`;
- copying a global `lib/client.js` into the vendor tree as a build shortcut
  (the build must use the vendored toolchain; see `tools/dev/vendor-build.sh`);
- starting a dev server on 3080, or killing/restarting the process on 3080;
- committing `runtime/`, `runs/`, tokens, or credentials.

## Start the isolated dev GUI

### Launch protocol (agents)

1. `bash tools/dev/gui.sh --json` — reuse the healthy server recorded in
   `runtime/gui.state`, else start one on the first free port from 3132. It
   prints one object: `status`, `url`, `port`, `pid`, `workspace`, `mode`
   (`built`/`source`/`external`), `permission`, and `permissionEffective` when the
   launcher can name the reach the host will really have.
2. Reply with the `url` and stop. Add `--verify` only when the launch claim
   needs a check.
3. A screenshot is evidence on request, not part of "start".
4. Never start a second host on the dev home and never touch port 3080; the
   recorded server is reused as-is, so the URL stays stable.

**Zero-approval launch.** Launching or restarting must not open an approval
card. Never call `plugin_manager` while launching — especially not `list_plugins`
or `list_bundles` to discover what is installed: DSH requires
`danger-full-access` for every `plugin_manager` action, so even a read opens an
approval and the launch stalls. Read the recorded server from
`runtime/gui.state`, the configured pack from the profile's `package.json` /
`cordis.patch.yml`, or ask the launcher with `bash tools/dev/gui.sh --json`.
If any launch step would request approval, stop and use the wrapper instead of
asking the user to approve a launch.

This is the launch face of [CHARTER §17](../../CHARTER.md): the same rule binds
every runtime step, and the metered extreme-situation valve (named situations,
in-conversation bilingual ask, recorded and metabolized) lives in
[the zero-approval policy](../../openspec/policies/zero-approval-runtime.md).

The dev wrapper is not a second launch order. The supported order is still
profile → install → `dsh --profile bizsim`
([distribution/contract](../distribution/contract.md#the-supported-path)); the wrapper adds the isolated
home, reuse/state, and port/URL handling around it. That is DSH's own entry
shape: `dsh` is the sole supported Node application launcher, `dsh web` boots the
`web` profile, and `--port`/`--no-open` are the Web app's flags
([CLI](../../vendor/dsh/apps/cli/README.md#entry-modes) ·
[application launch](../../vendor/dsh/docs/architecture.md#application-launch) ·
[`dsh web`](../../vendor/dsh/docs/cli-help.md#dsh-web)).

The wrapper performs exactly those three steps, in order:

1. **profile** — created from the shipped web template only when missing;
2. **install** — the native plugin-add step only when the profile lacks the
   pack (a `link:` install in dev, P2); the exact command is in
   [README#install](../../README.md#install-in-five-minutes);
3. **launch** — `dsh --profile bizsim --port <n> --no-open` with
   `BSIM_WORKSPACE` set. The CLI may be the built artifact, the tsx source, or
   an installed `dsh` passed with `--dsh-bin`; all are the same entry, and the
   wrapper adds no fourth start path.

It sources [`tools/dev/env.sh`](../../tools/dev/env.sh) for the isolated home, then runs
those steps. The launch uses the built CLI from the pinned tree
(`vendor/dsh/apps/cli/lib/bin.js`) when present and falls back to the tsx source
CLI; `--source` forces the tsx form even when the built CLI exists (the
documented source path, for parity/debugging). The dev deviations are the ones
in the parity table: the pack is a `link:` install (P2) and the CLI is the
vendored tree (P3).

A fresh clone has no `vendor/dsh/apps/web/dist/index.html` or
`apps/cli/lib/bin.js`: both are local build outputs. When the vendored Web build
is absent, launch with an installed DSH of the pinned version instead:

```sh
bash tools/dev/gui.sh --dsh-bin dsh --verify
```

`--dsh-bin dsh` walks `PATH` directly (skipping the checkout and shell functions), or takes an explicit `/path/to/dsh`.
The `pack-install` half of `pnpm verify` automatically resolves an installed `dsh` from `PATH` when `vendor/dsh/apps/web/dist/index.html` is absent (or accepts `DSH_BIN=/path/to/dsh`). Without either a vendored Web build or an installed `dsh`, `pack-install` stops with an actionable error instead of a missing `clientModules` service. That fallback does not cover `static-shapes`, `lint`, or `docs-links`: they still need the vendored DSH build (`bash tools/dev/vendor-build.sh`, after installing the vendor dependencies).

`pnpm test` is not covered by that fallback: `client-modules.spec` imports the
built loader, so a fresh clone without the vendor build stops with the runner's
`vendor build missing` hint. Build once:

```sh
CI=true pnpm --dir vendor/dsh install --frozen-lockfile --pm-on-fail=ignore
bash tools/dev/vendor-build.sh
```

`bash tools/dev/gui.sh --check` prints the launch readiness without starting a server.
For the same fresh-clone sequence as one command, `pnpm bootstrap` probes the
`vendor/dsh` submodule, the vendored dependencies, `node_modules`, the pack
`lib/`, and the vendor Web build, runs only the missing steps in dependency order
(submodule → vendored install → root install → builds), then `verify:fast`;
`--check` prints the plan. It refuses Node outside `^24.22.3 || >=26.13.1` (including Node 25).
The page probe uses the same `PATH` resolution automatically:
`node probes/e2e/dsh-page.ts` (or pass `--dsh-bin /path/to/dsh`).
For the build details and `--dsh-bin` fallback when the vendored Web build is skipped, see
[tools/dev/README](../../tools/dev/README.md#vendor-full-build-webpreview).

The same `lib/` build is required before `pnpm verify`: the `pack` gate reads
`packages/bizsim-pack/lib/` (gitignored). Run `pnpm build:pack` once after
install; `pnpm export-dist` also builds it before packing. The vendored DSH
build above is also required; the clean-clone table in
[evaluation](evaluation.md#clean-clone-baseline) is the single sequence.

```sh
pnpm dev:gui                    # reuse the recorded server, else start one
pnpm dev:gui --workspace ~/my-project
pnpm dev:gui --verify           # + one curl of the page and /bizsim/workspace
pnpm dev:gui --status           # pid/port/url, no side effects
pnpm dev:gui --stop
pnpm dev:gui --reap-ghosts      # safely clean verified same-home ghost session.lock holders before start/stop
pnpm dev:gui --source            # force the tsx CLI (parity/debug)
pnpm dev:gui --dsh-bin dsh --verify   # fresh clone without vendor Web build
pnpm dev:gui --check             # readiness only; no server
```

It records `runtime/gui.state` (pid, port, token URL, workspace; gitignored) and
prints the token URL. A healthy recorded server is reused as-is, so the launcher
never starts a second host on the dev home and the URL stays stable; `--restart`
replaces it. When `ps` is restricted by a caller sandbox (`EPERM`), `tools/dev/lib/dev-instance.ts`
falls back to `lsof` open-handle attribution inside `runtime/harness-home` before
reusing or stopping a recorded server, and refuses to signal any PID whose port ownership
cannot be safely verified. Before spawning a new server, `gui.sh` also checks
`runtime/harness-home/sessions/**/session.lock` for active ghost holders outside
`runtime/gui.state` and blocks fail-loud with PID/lock diagnostics unless `--reap-ghosts`
is passed. A cold start picks the first free port from 3132, waits for the
URL, and runs `dsh --profile bizsim --port <n> --no-open` (built CLI when
present) with `BSIM_WORKSPACE` set (defaulting to the gitignored
`runtime/default-bsim-workspace` so dev runs do not pollute the repository root
or host `~/Documents`; pass `--workspace <dir>` to override). The install step runs only when the profile or its link is missing. `--overlays` adds the two dev-only overlays and `--inspector` mounts DSH's experimental `inspector-profile` (which enables plaintext `captureFetch: true` request-header capture); neither is product evidence (P6), and `gui.sh` refuses to reuse a recorded server across `--inspector`, `--overlays`, or explicit `--permission-mode` / `--dsh-bin` switches so plain runs never inherit dev overlays or plaintext capture. `--json` prints one object, including `mode` (`built`, `source`, or `external`) and optional `inspector` / `overlays` booleans.

`bash tools/dev/gui.sh <args>` is the same script without the pnpm wrapper; scripted
agents use it (about 0.1s on reuse vs about 0.5s through pnpm, and pnpm's first
run after idle can take seconds).

### Startup path

Measured on 2026-11-05, macOS, rc.5:

| Route | Time |
|---|---|
| healthy server recorded (reuse) | ~0.03–0.14s via the script; ~0.5s via pnpm |
| no server, built CLI (`lib/bin.js`) | ~1.3s to the URL; ~1.1s cold page on top |
| no server, tsx fallback | ~4s warm cache, ~7s cold cache |
| `tools/dev/vendor-build.sh --clean` after a pin change | minutes, once |

Agent order (the three DSH steps above stay the order):

1. `bash tools/dev/gui.sh --json` — if a server is recorded and healthy, use its URL;
   do not restart it.
2. No server → the built CLI is used when `vendor/dsh/apps/cli/lib/bin.js`
   exists; otherwise the launcher prints the tsx fallback hint and you run
   `bash tools/dev/vendor-build.sh --clean` once.
3. `pnpm dev:gui` is the same script plus pnpm; it is the human command, not the
   hot path.
4. Measure before optimizing:

```sh
time bash tools/dev/gui.sh --json                    # reuse
time bash tools/dev/gui.sh --restart --json --verify # stop + cold start + verify
```

The page is not the bottleneck: first contentful paint is ~0.4s on a cold
browser cache and ~0.2s warm.

The manual form stays for debugging and for a one-off overlay:

```sh
cd "$(git rev-parse --show-toplevel)"
source tools/dev/env.sh
pnpm -s dsh --profile bizsim \
  --patch tools/dev/overlays/dev-fullaccess.yml \
  --patch tools/dev/overlays/dev-openrouter.yml \
  --port 3132 --no-open   # pick a free non-3080 port if taken
```

`dev-fullaccess.yml` is a macOS Seatbelt workaround and `dev-openrouter.yml` is
a provider fallback; both are dev-only and never part of the pack.

## Permission mode of the dev host

The dev host's DSH file policy is a **launch decision**, not a per-command one,
and the wrapper now names it on every start (`permission <mode>` in the status
line and `"permission"` in `--json`). Precedence:

```text
--permission-mode <m>  >  runtime/dev-permission-mode (local, gitignored)  >  workspace-write
```

The four modes are DSH's own ([permission presets](https://github.com/deepseek-ai/deepseek-harness)):

| mode | sandbox | approval | effective meaning |
|---|---|---|---|
| `read-only` | read-only | ask | no writes; escalation prompt if one is attempted |
| `workspace-write` | workspace-write | ask | writes inside the workspace; outside writes prompt |
| `danger-full-access` | danger-full-access | never | DSH adds no restriction and asks nothing |
| `auto-approval` | danger-full-access | ask | same reach, risky calls routed to the auto-approval plugin |

**`permission` is the request; `permissionEffective` is the reach.** The host is a
child of the shell that ran the wrapper, and a sandbox profile crosses fork/exec, so a
confined caller (an agent's bash, a sandboxed terminal) hands its own profile to the
host. The requested mode can then only mean "DSH adds no confinement": it never widens
what the caller already had. The wrapper writes one probe file under
`${BSIM_GUI_PROBE_DIR:-$HOME}`, and when that write is refused it records
`GUI_PERMISSION_EFFECTIVE=caller-sandbox` in `runtime/gui.state` (and `permissionEffective` in `--json`), prints it in
the status line and `check`, and warns on start; with no directory to probe it records
`unknown` rather than reading as delivered. `status` and a reused host report the
recorded value instead of the current shell's probe; a state recorded before this field
existed reports none rather than guessing.

**Why this machine persists `danger-full-access`.** The outer macOS sandbox
cannot host a nested seatbelt: `sandbox-exec -p '(version 1)(allow default)'
/bin/echo ok` exits 71 with `sandbox_apply: Operation not permitted`. Under
`workspace-write` every bash call therefore fails closed
(`SANDBOX_UNAVAILABLE`) and the user is asked to escalate on each one. The
wrapper is not special-casing anything: it sets `DSH_PERMISSION_MODE` before
launch, which is the same switch the host's base patch reads.

```sh
# this machine (already written; one line, survives reboots of the host)
printf 'danger-full-access\n' > runtime/dev-permission-mode

# explicit, one launch only
bash tools/dev/gui.sh restart --permission-mode danger-full-access --verify

# go back to the confined default once the probe above prints ok
rm runtime/dev-permission-mode && bash tools/dev/gui.sh restart --verify
```

`tools/dev/overlays/dev-fullaccess.yml` is the same decision expressed as a
Cordis patch (`permission.presets.defaultPreset`), used when composing with
`--overlays`; both are dev-only and never product evidence (P6). The base env
switch is the shorter path and is what the wrapper prints.

Two facts the agent must not confuse:

- **The mode is fixed at launch**, so it is identical for every turn and every
  input — pasted text, an issue file, a web page, another repo. Content
  provenance never upgrades or downgrades the mode.
- **`danger-full-access` is a DSH-layer statement.** The operating system's
  confinement and the parent process's still apply, and the parent can be the caller's
  own: a host started from a confined shell inherits exactly that shell's write set,
  whatever the mode says. Writes the mode seems to promise (for example under the
  global home) can still be refused.

**The runtime banner is not the reach.** Every session sees `Current DSH file policy:
…` in its runtime context; the vendor's `dsh-sandbox-policy` renders that sentence
(`vendor/dsh/packages/sandbox/sandbox-policy/src/index.ts`), and it describes only the DSH layer.
When the host inherits a narrower caller profile it can overstate what is writable —
measured on 2026-12-01, a host launched from a confined agent shell could write
`runtime/` and `/tmp` and nothing else while the banner still read
`danger-full-access`. Treat `GUI_PERMISSION_EFFECTIVE` in `runtime/gui.state` (the
`permissionEffective` field in `--json`) and an actual write as the reach; never read the
banner as a capability fact.

That overstatement is a **recorded host gap**, not something this repository can fix:
the vendor tree is read-only, and the sentence has no inheritance-aware variant yet.
The host could cheaply detect an inherited seam (one
`sandbox-exec -p '(version 1)(allow default)' /bin/echo ok` returning `71`) but it does
not probe and exposes no inherited-seam field in the session log; the banner itself is
rendered from the resolved mode alone, so no probe input could reach it without a vendor
change. Until a vendor bump changes that, the wrapper's measured reach is the only honest
statement, and the banner must be read as "DSH adds no confinement", not "you may write
anywhere". This is the danger-full-access host gap; re-check it on every vendor bump.

Which launch paths honor the local file:

| path | honors `runtime/dev-permission-mode`? |
|---|---|
| `pnpm dev:gui` / `bash tools/dev/gui.sh …` | yes — resolves it and prints the effective mode |
| `bash tools/dev/headless.sh "…"` | yes — same resolution before the one-shot |
| any shell that sourced `tools/dev/env.sh` (the documented dev entry) | yes — the same file, exported; covers a hand-typed `dsh --profile bizsim` and `bsim start` from that shell |
| a shell that did not source `env.sh` | no — export `DSH_PERMISSION_MODE` yourself or use the wrapper |
| repository gates (`pnpm verify` → `pack-install`) | **pinned back to `workspace-write`** on purpose, so product evidence still proves the shipped composition |

The file is the dev convenience; the environment variable is the contract
([base patch](../../vendor/dsh/packages/bundle/base/cordis.patch.yml) reads
`DSH_PERMISSION_MODE`). `checks/release/profile-smoke.ts` sets
`DSH_PERMISSION_MODE=workspace-write` for its children, so a developer's local
full-access default can never turn the install gate into a full-access run — the
green still means "the tarball works under the product default".

## Troubleshooting with DSH native tools and BizSim probes

Use DSH's native observability surfaces first, then BizSim's read-only domain
probe for cross-subagent smells and projection checks:

| Symptom | Step 1 — DSH native tool | Step 2 — BizSim tool |
|---|---|---|
| Single turn slow, tool error, TTFT/args inspection | Open the Web session's **Trajectory** tab (`ui-trajectory`) for the turn/step timeline and record inspector — the composed BizSim profile hides it by default, so engineers re-enable it with a `- id: ui-trajectory` + `disabled: false` row in the profile patch | In dev, launch `bash tools/dev/gui.sh --inspector` to opt-in mount DSH's `inspector-profile` (`inspector` + `session-inspector` + `client-ui-stats`) via `--patch` without touching the shipped pack (note: enables plaintext `captureFetch: true`, so plain `gui.sh` replaces it instead of reusing), then run `pnpm probe:inspector` to export a sanitized JSON snapshot of Cordis fibers, slots, and services |
| Hand off a broken run for offline forensics | The composed BizSim profile disables `session-log-download` by default; engineers re-enable `- id: session-log-download` + `disabled: false` in the profile patch to use **`/export`** in Web chat (`dsh-session-<id>.zip` with Lead + descendants + attachments) | Run `pnpm probe:trajectory -- --zip <export.zip> [--json]` (no `$DSH_HOME` needed), or run `DSH_HOME="$PWD/runtime/harness-home" pnpm probe:trajectory -- --run <runDir>` directly without `/export` |
| Suspected role-boundary edit, `sleep` polling, gate thrashing, or Cockpit panel drift | Inspect `bsim trace <run>` and native `sessionStats` | Run `DSH_HOME="$PWD/runtime/harness-home" pnpm probe:trajectory -- --run <runDir>` to check the full subagent tree, smells, `logs/checks.md`, and raw ↔ summary ↔ Cockpit consistency |
| Web boot or plugin-load failure | Read DSH's `$DSH_HOME/logs/startup-*.log` | Run `bsim doctor` to verify profile, pack, and workspace setup |
| Suspected `/bizsim/*` 4xx/5xx refusal, egress denial, or runtime smell | Check DSH DevTools / Network (`inspector-profile`) and Cordis `ctx.logger.buffer` | Inspect `$DSH_HOME/logs/bizsim-host.jsonl` (redacted rotating JSONL written via `ctx.logger.exporter()`; auto-sliced by `probe:trajectory`) |
| Session locked (`writer-held`), ghost dev GUI, or live dev-tab incident | Check DSH Web alert toast and `$DSH_HOME/logs/startup-*.log` | Run `pnpm probe:dev-incident` (read-only snapshot of `gui.state`, ghosts, `session.lock`, and redacted log alerts); pass `--reap-ghosts` to `tools/dev/gui.sh` if a ghost holds `session.lock` |

## Audit

```sh
echo "$DSH_HOME"          # must be <repo>/runtime/harness-home
lsof -tiTCP:3080          # the global GUI must still be the same process
pnpm verify               # includes the dev-isolation gate
```

The `dev-isolation` gate in `checks/gates/dev-isolation.ts` checks the forced
`DSH_HOME`, the documented contract, and that repo scripts do not reference
`~/.dsh` or port 3080.

## See also

- Dev tree and build: [tools/dev/README](../../tools/dev/README.md)
- Observation tools: [probes](../../probes/README.md)
- What stays out of git: [repo-hygiene](repo-hygiene.md)
- Measured clean-clone baseline: [evaluation](evaluation.md#clean-clone-baseline)
- The isolation & polite-guest guardrail: [R-005](../../openspec/rejected/platform.md#r-005)
