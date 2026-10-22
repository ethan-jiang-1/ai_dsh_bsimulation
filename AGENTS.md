# AGENTS.md — BizSim on DSH

DSH-native BizSim plugin: a business plan (BP) goes in; a governed what-if
simulation, expert panel, and decision brief come out. **DSH is the skeleton.**
The pinned `vendor/dsh` submodule is the host authority; BizSim is a domain pack.

## Entry chain

Read in this order, do not skip:

1. this file — layout, commands, rules;
2. [CONTEXT-MAP.md](CONTEXT-MAP.md) — DSH Host / Plugin Product / OpenSpec Governance, shared words;
3. [docs/00-index.md](docs/00-index.md) — where each kind of fact lives;
4. [docs/guides/60-dev-loop.md](docs/guides/60-dev-loop.md) — how to change and verify.

For a product run, read `packages/bizsim-pack/workspace/AGENTS.md` (the run
manual), not this file.

## Layout

```text
vendor/dsh/                  pinned DSH submodule (gitlink; init before use)
packages/bizsim-pack/        the only publish unit: presets/skills/workspace/bsim/client
dev/                         tracked dev env: env.sh, vendor-build.sh, hooks
runtime/                     gitignored dev DSH home and smoke residue
runs/                        gitignored product run bundles
checks/                      dev gates and audits
probes/                      live observation (page render, page turn, session log)
tests/                       keyless tests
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
pnpm bsim --help             # product CLI: init/status/check/advance/decide/session/feedback/trace/publish
pnpm dsh --profile bizsim --port 3132   # dev Web surface; never the default 3080

# Full host/client build (client UI or clean profile install; later round):
pnpm --dir vendor/dsh install && bash dev/vendor-build.sh
```

## Rules

- **DSH-first.** Use preset / bundle / session / tools / client slots. Do not
  invent a parallel runtime. If DSH lacks a carrier, record the gap in
  `_backlog/issues/` and use a public extension point.
- **Vendor is read-only.** `vendor/dsh` is a pinned submodule; do not edit it.
  First clone: `git submodule update --init --recursive`.
- **Isolated dev home.** Run every agent/dev command with
  `DSH_HOME=runtime/harness-home` (source `dev/env.sh`). Never write `~/.dsh`,
  never install/enable/disable global plugins, and never bind or reconfigure the
  `3080` GUI. The global home is read-only; a global change needs explicit user
  authorization. See [guides/63-dev-environment.md](docs/guides/63-dev-environment.md).
- **One state writer.** Product state is `runs/<slug>/state.json`, written only by
  `bsim`. The DSH session log is the execution event source, not business state.
- **Two ledgers, one implementation channel.** `_backlog` is intent/analysis;
  `openspec` is authority/contract; implementation goes through a change.
- **Minimal change set.** One issue maps to the fewest OpenSpec changes: 0 for
  pure implementation/docs, 1 by default, N only at independent capability/
  contract or independent-landing boundaries. The issue's `## Change map` and
  the proposal's `## Decomposition` record why; OpenSpec owns the boundaries.
- **No notes layer.** Decisions: `openspec/changes/<id>/design.md` + one-line
  `docs/decisions.md` entries. Issues graduate to changes via
  `_backlog/methods/issues-to-openspec.md`.
- **Product gate ≠ dev gate.** `bsim check` is a run gate; `pnpm verify` and
  `pnpm test` are repository gates. Both must stay honest.
- **Report only checks actually run.** Never claim a run or a model behavior
  from a static check.

## Current status

P1/P2 hardening: pinned DSH submodule, pack, Lean presets/skills, workspace
templates, `bsim` state/gates, trace/feedback, isolated dev home, and a dev Web
GUI. L0/L1/L2-lite and controlled fixture runs have been observed; the Agent
Team slice has an open H1 PEV adjudication. Client UI, npm/lib release, safe
sandbox, and real human H1/H2 are later work.
