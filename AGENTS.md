# AGENTS.md — BizSim on DSH

DSH-native BizSim plugin: a business plan (BP) goes in; a governed what-if
simulation, expert panel, and decision brief come out. **DSH is the skeleton.**
The pinned `vendor/dsh` submodule is the host authority; BizSim is a domain pack.

## Entry chain

Start here; load the next doc only when the task needs it:

| When | Read |
|---|---|
| every task starts here | this file — layout, commands, rules |
| you are about to change behavior or accept a change | [CHARTER.md](CHARTER.md) — invariants, owners, detectors |
| you are publishing or changing the delivery (profile, install, data, lifecycle) | [docs/guides/68-distribution.md](docs/guides/68-distribution.md) — six axes and the supported lifecycle |
| you are changing the package form (bundle/preset/skill/client) | [docs/guides/67-dsh-pack-conformance.md](docs/guides/67-dsh-pack-conformance.md) — the plugin-publish contract |
| a product term is ambiguous, or you are naming an artifact | [CONTEXT-MAP.md](CONTEXT-MAP.md) + [docs/CONTEXT.md](docs/CONTEXT.md) |
| you need to locate a fact | [docs/00-index.md](docs/00-index.md) |
| you are about to edit code, tests, or docs | [docs/guides/60-dev-loop.md](docs/guides/60-dev-loop.md) |
| you are running the product | [scaffold/AGENTS.md](packages/bizsim-pack/scaffold/AGENTS.md), the run manual copied from the pack's run scaffold assets |

The chain is a budget, not a checklist: a fresh agent should reach a narrow,
task-specific diff without reading every design doc first.

## Layout

```text
vendor/dsh/                  pinned DSH submodule (gitlink; init before use)
packages/bizsim-pack/        the only publish unit: presets/skills/run scaffold/bsim/client
_dist/                      generated handoff: tarball (ignored) + tracked 安装手册.md
dev/                         tracked dev env: env.sh, vendor-build.sh, hooks
runtime/                     gitignored dev DSH home and smoke residue
runs/                        this repo's gitignored dev run set (a workspace)
checks/                      dev gates and audits
probes/                      live observation (page render, page turn, session log)
tests/                       keyless tests
snapshots/                   tracked observation fixtures (page and session log)
docs/                        current contracts, design, guides
_backlog/                    issues / bugs / research / methods / triggers (non-authoritative)
openspec/                    capability specs and changes (authoritative contracts)
```

No `notes/` lifecycle directory. No `_backlog/plans/`. A change's design
reasoning lives in `openspec/changes/<id>/design.md`; cross-change decisions
get one line in [docs/decisions.md](docs/decisions.md).

## Commands

```sh
git submodule update --init --recursive  # fetch pinned vendor/dsh
pnpm install                 # install root + vendor workspace deps
source dev/env.sh            # DSH_HOME=runtime/harness-home; bare dsh is intercepted
pnpm dsh --version           # submodule source CLI; full client build is optional
pnpm verify                  # L0 structure gates
pnpm test                    # keyless tests
pnpm openspec:check          # openspec validate + change/card shape
pnpm bsim --help             # product CLI: setup/init/list/index/start/adopt/doctor/status/check/...
pnpm export-dist             # pack -> _dist/ tarball + generated 安装手册.md
pnpm dsh --profile bizsim --port 3132   # dev Web surface; never the default 3080

# Full host/client build (client UI or clean profile install; later round):
# the client bundle step is currently blocked; see dev/README.md
pnpm --dir vendor/dsh install && bash dev/vendor-build.sh
```

## Rules

- **DSH-first.** Use preset / bundle / session / tools / client slots. Do not
  invent a parallel runtime. The delivery unit is a distribution, not a plugin:
  the host owns install, profile writes and launch; see
  [68-distribution](docs/guides/68-distribution.md). If DSH lacks a carrier, record the gap in
  `_backlog/issues/` and use a public extension point.
- **Vendor is read-only.** `vendor/dsh` is a pinned submodule; do not edit it.
  First clone: `git submodule update --init --recursive`.
- **Isolated dev home.** Run every agent/dev command with
  `DSH_HOME=runtime/harness-home` (source `dev/env.sh`). Never write `~/.dsh`,
  never install/enable/disable global plugins, and never bind or reconfigure the
  `3080` GUI. The global home is read-only; a global change needs explicit user
  authorization. See [guides/63-dev-environment.md](docs/guides/63-dev-environment.md).
- **Portable by default.** Track a file only if a fresh clone needs it to build,
  test, review, or continue the work. `runtime/`, `runs/`, `.dsh/`, `.agents/`,
  `.pi/`, build output, logs, and observation evidence stay local. Assume a
  different OS, shell, Chrome path, and no `~/.dsh`; branch on the platform
  instead of hardcoding one. See
  [guides/64-repo-hygiene.md](docs/guides/64-repo-hygiene.md).
- **One handoff directory.** `_dist/` holds the generated tarball and the generated install manual; only `_dist/安装手册.md` may be tracked. See [65-release](docs/guides/65-release.md).
- **One version, one tag.** `packages/bizsim-pack/package.json` is the canonical
  version; the root mirrors it; a release tag is the same string without `v`.
  `pnpm verify` rejects drift. See
  [guides/65-release.md](docs/guides/65-release.md).
- **One state writer.** Product state is `<workspace>/runs/case-<slug>/state.json`,
  written only by `bsim`. The DSH session log is the execution event source, not
  business state. The Lead session is created on the project workspace and bound
  to the run; a cwd-is-run session is legacy.
- **Two ledgers, one implementation channel.** `_backlog` is intent/analysis;
  `openspec` is authority/contract; implementation goes through a change.
- **Minimal change set.** 0/1/N changes or a `carried_by` relation per issue,
  decided by capability/landing/review boundaries and recorded in
  `## Change map` / `## Decomposition`. Procedure:
  [issues-to-openspec](_backlog/methods/issues-to-openspec.md).
- **One vocabulary.** Coined and retired words live in
  [docs/CONTEXT.md](docs/CONTEXT.md); the `terms` gate fails a live carrier that
  reintroduces a retired word. Do not coin a second name for the same object.
- **No notes layer.** Decisions: `openspec/changes/<id>/design.md` + one-line
  `docs/decisions.md` entries. Issues graduate to changes via
  `_backlog/methods/issues-to-openspec.md`.
- **Product gate ≠ dev gate.** `bsim check` is a run gate; `pnpm verify` and
  `pnpm test` are repository gates. Both must stay honest.
- **Report only checks actually run.** Never claim a run or a model behavior
  from a static check.

## Current status

Lives in [README](README.md#status). Do not restate it here: a second copy drifts.
