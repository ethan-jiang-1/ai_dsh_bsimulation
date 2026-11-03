# BizSim on DSH

A DSH-native **distribution**: the pack ships a bundle, a dedicated `bizsim`
profile starts it, and the product works inside a user-specified project
directory. A business plan (BP) goes in; a governed what-if simulation, an
independent expert panel, and a decision brief come out — written into that
project. Humans keep the business decision.

## What "distribution" means here

```text
① the pack        presets · skills · scaffold · bsim CLI · host half · cockpit   read-only
② the profile     dsh --profile bizsim, its bundle roster, its settings          user-owned, repairable
③ your workspace  your project directory; <workspace>/runs/ is all BizSim writes user-owned
```

The six decisions that make this a distribution (runtime, profile, patch layer,
app surface, Harness home and data, lifecycle), and what we own on each, are in
[68-distribution](docs/guides/68-distribution.md). The pack is the only publish
unit; the profile is not a release artifact.

The plugin's whole surface ships inside the pack. The only thing it creates in
your project is **`runs/`**: one folder per question (`runs/case-<slug>/`), with
its inputs, basis, scenarios, panel verdicts, and `deliverables/FINAL.md` inside.
Nothing else in your project is created, edited, or deleted.

A Lead session is created on **your project** (`header.cwd`), then bound to the
run as its effective working directory. That is what lets the product act on the
workspace while the run keeps its own instructions and artifacts.

## Status

> **Status: 0.4.0 distribution correction.** The delivery contract (six axes),
> the terminology ledger, the per-fact data card and the host-only lifecycle are
> in place. The pack installs through the in-app Plugins page or `dsh plugin`;
> the data CLI runs from the installed pack and is not a `bin` or a launch entry.
> npm publication is still pending. The keyless real-page probe reaches the
> installed host but stops at the empty Decision surface; the model-driven turn is
> a controlled observation, and no human (L4) evidence is claimed.

## Install (DSH Plugins page or `dsh plugin`)

The pack is a normal DSH bundle. Create the dedicated profile once, install the
pack through the host's own channel, then start the profile:

```sh
dsh --profile bizsim --from-default-profile web --dump-config   # once; destructive reset, no boot
dsh plugin --profile bizsim add /path/to/dsh-bizsim-pack-0.4.0.tgz
dsh --profile bizsim --port 3132
```

The in-app **Plugins** page takes the same spec (local tarball, absolute path, or
a registry version after publication). After a CLI install, **restart the
profile**: bundle membership is read at startup.

`bsim setup` is **not required to start** (optional). It records which project this profile points at
and where the pack is installed; it does not install, create, or edit a profile:

```sh
bsim() { node "$DSH_HOME/profiles/bizsim/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs" "$@"; }
bsim setup --profile bizsim --workspace ~/projects/acme
```

CLI automation is web-only: `dsh plugin --profile bizsim add <spec>` (never
`--profile desktop`). `--dump-config` does not import modules; a real launch is
the proof (no `did not activate`).

## Quick start

```sh
# after the pack is installed (see above), point it at a project and start
bsim setup --workspace ~/projects/acme        # records the default; no reinstall
bsim start --workspace ~/projects/acme --port 3132

# or create one review from the CLI
bsim init --workspace ~/projects/acme --bp ./acme-bp.md --type decision_review \
  --question "East-China DC: build now or phase it?"
bsim list --workspace ~/projects/acme
```

`bsim start` execs the native `dsh --profile bizsim` with `BSIM_WORKSPACE`; the
page reads it through `GET /bizsim/workspace`. Without a workspace it still
starts and the first screen asks for one. The old `--data` / `BSIM_CASES` /
`casesRoot` path is removed; an old run set is imported once with
`bsim adopt /old/cases/case-x --workspace ~/projects/acme` (copy by default).

## Layout

See [AGENTS.md](AGENTS.md) for the full layout and rules. Short version:

- `vendor/dsh/` — pinned DSH submodule (run `git submodule update --init --recursive` first)
- `packages/bizsim-pack/` — the only publish unit: presets, skills, scaffold,
  `bsim` CLI, host half, cockpit client
- `_dist/` — generated handoff: tarball (ignored) + tracked [安装手册](_dist/安装手册.md)
- `dev/`, `runtime/`, `runs/` — dev environment, isolated home, and this repo's dev run set
- `_backlog/`, `openspec/`, `docs/` — intent, contract, current documentation

## Develop

```sh
git submodule update --init --recursive
pnpm install
source dev/env.sh          # DSH_HOME=runtime/harness-home
pnpm verify                # L0 structure gates
pnpm test                  # keyless tests
pnpm bsim --help
pnpm export-dist           # _dist/ tarball + generated install manual
```

The Web surface for development: `pnpm dsh plugin --profile bizsim add link:./packages/bizsim-pack`
then `pnpm dsh --profile bizsim --port 3132 --no-open`.

Always pass a non-3080 `--port` (3080 is the global GUI and out of bounds); see
[guides/63-dev-environment.md](docs/guides/63-dev-environment.md).

## Design

Start at [docs/00-index.md](docs/00-index.md), then:

- [docs/guides/68-distribution.md](docs/guides/68-distribution.md) — the six axes and the lifecycle
- [docs/design/10-architecture.md](docs/design/10-architecture.md)
- [docs/design/20-roles.md](docs/design/20-roles.md)
- [docs/design/30-simulation-method.md](docs/design/30-simulation-method.md)
- [docs/design/50-run-state.md](docs/design/50-run-state.md)
- [docs/design/80-case-data.md](docs/design/80-case-data.md) — the per-fact data card

## Non-goals (v1)

No forecast, no automatic decision, no Monte Carlo, no audit/legal/tax opinion; no Desktop app, no second launcher, no second installer, no second updater.
