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

> **Status: 0.5.0 distribution correction.** The delivery contract (six axes),
> the terminology ledger, the per-fact data card and the host-only lifecycle are
> in place. The pack installs through the in-app Plugins page or `dsh plugin`;
> the data CLI runs from the installed pack and is not a `bin` or a launch entry.
> npm publication is still pending. The keyless real-page probe mounts the pack
> in a real npm `dsh`, binds a live session, and renders the case document —
> eight checks, `DSH_BIN="$(type -P dsh)" pnpm test:page:dsh`, on a pinned host.
> The model-driven turn is a controlled observation, and no human (L4) evidence
> is claimed.

## Install (DSH Plugins page or `dsh plugin`)

The pack is a normal DSH bundle. Create the dedicated profile once, install the
pack through the host's own channel, then start the profile:

```sh
dsh --profile bizsim --from-default-profile web --dump-config   # once; destructive reset, no boot
dsh plugin --profile bizsim add /path/to/dsh-bizsim-pack-0.5.0.tgz
dsh --profile bizsim --port 3132
```

The in-app **Plugins** page takes the same spec (local tarball, absolute path, or
a registry version after publication). After a CLI install, **restart the
profile**: bundle membership is read at startup.

`bsim setup` is **not required to start** (optional). It records which project
this profile points at and where the pack is installed. It never installs the
pack, never writes a profile row or patch, and never adds a product default; it
**may** create the bare web profile when that profile does not exist yet:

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
pnpm dev:gui               # isolated Web GUI; reuse-first, prints the URL
pnpm bsim --help
pnpm export-dist           # _dist/ tarball + generated install manual
```

The dev Web surface is `pnpm dev:gui`: reuse-first, it starts the profile and
prints the token URL (`--overlays` adds the dev-only patches). Ports stay
non-3080; see [guides/63-dev-environment.md](docs/guides/63-dev-environment.md).
Scripted agents call `bash dev/gui.sh --json` directly; pnpm adds startup cost.

## Design

The map is [docs/00-index.md](docs/00-index.md): one question per row, no second
hand-kept index. Non-negotiables live in [CHARTER.md](CHARTER.md), the vocabulary
in [CONTEXT-MAP.md](CONTEXT-MAP.md), and what "done" means in
[docs/evaluation.md](docs/evaluation.md).

## Non-goals (v1)

No forecast, no automatic decision, no Monte Carlo, no audit/legal/tax opinion; no Desktop app, no second launcher, no second installer, no second updater.
