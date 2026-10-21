# BizSim on DSH

A DSH-native plugin that turns a business plan (BP) into a governed what-if
simulation, an independent expert panel, and a decision brief. Humans keep the
business decision.

> **Status: P0 framework.** The repo has the DSH host copy, pack skeleton, Lean
> role presets, workspace templates, thin `bsim` CLI, OpenSpec capability specs,
> and L0/keyless tests. It is not yet an installed product run.

## What it does

1. **BP intake** — extract claims, numbers, assumptions, and gaps.
2. **Simulation Basis** — a `B-*` ledger of what may be used, how, and with
   which limits.
3. **Scenario model** — a deterministic driver tree and base/upside/downside
   scenarios; no probability distributions in v1.
4. **Team + panel + red team** — analysis over DSH Agent Teams, independent
   panel verdicts, adversarial failure modes.
5. **Decision brief** — evidence-bound `FINAL.md`, with dissent and open gaps.

## Quick start

```sh
git submodule update --init --recursive
pnpm install
source dev/env.sh
pnpm dsh --version    # submodule source CLI; no full client build needed
pnpm verify
pnpm test
pnpm bsim --help
```

Full host/client artifacts for client UI or a clean profile install (later
round) need the vendor tree's own devDependencies:

```sh
pnpm --dir vendor/dsh install
bash dev/vendor-build.sh
```

The Web surface is where presets mount:

```sh
pnpm dsh --profile web
```

## Layout

See [AGENTS.md](AGENTS.md) for the full layout and rules. The short version:

- `vendor/dsh/` — pinned DSH submodule (run `git submodule update --init --recursive` first)
- `packages/bizsim-pack/` — the only publish unit
- `dev/`, `runtime/`, `runs/` — dev environment, dev home, product run data
- `_backlog/`, `openspec/`, `docs/` — intent, contract, current documentation

## Design

Start at [docs/00-index.md](docs/00-index.md), then:

- [docs/design/10-architecture.md](docs/design/10-architecture.md)
- [docs/design/20-roles.md](docs/design/20-roles.md)
- [docs/design/30-simulation-method.md](docs/design/30-simulation-method.md)
- [docs/design/50-run-state.md](docs/design/50-run-state.md)

## Non-goals (v1)

No forecast, no automatic decision, no Monte Carlo, no audit/legal/tax opinion.
