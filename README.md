# BizSim on DSH

A DSH-native **plugin product**: the pack ships a dedicated launch profile, and
after launch the product works inside a user-specified project directory. A
business plan (BP) goes in; a governed what-if simulation, an independent expert
panel, and a decision brief come out — written into that project. Humans keep the
business decision.
## What "product" means here
```text
① the pack       presets · skills · scaffold · bsim CLI · host half · cockpit   read-only
② the profile    dsh --profile bizsim, its bundle roster, its setup record       user-owned, repairable
③ your workspace your project directory; <workspace>/runs/ is all BizSim writes
```

The plugin's whole surface ships inside the pack. The only thing it creates in
your project is **`runs/`**: one folder per question (`runs/case-<slug>/`), with
its inputs, basis, scenarios, panel verdicts, and `deliverables/FINAL.md` inside.
Nothing else in your project is created, edited, or deleted.

A Lead session is created on **your project** (`header.cwd`), then bound to the
run as its effective working directory. That is what lets the product act on the
workspace while the run keeps its own instructions and artifacts.
## Status

> **Status: 0.3.0 plugin-as-product correction landed.** Session identity
> (project workspace + bound run), path/provenance, the profile install surface,
> the data card, README/`_dist` and the pack `workspace/` → `scaffold/` rename are
> in place. The pack is installed through the in-app Plugins page (local tarball)
> or CLI; npm publication is still pending. The page/real-session probe is not
> available here; no page or human evidence is claimed.

## Install (DSH Plugins page)

The pack is a normal DSH bundle. Create the dedicated profile once, then install
it through the in-app **Plugins** page (web and Desktop use the same current
profile), pointing at the local tarball or an unpacked absolute path:

```sh
dsh --profile bizsim --from-default-profile web --dump-config   # once
dsh --profile bizsim --port 3132 --no-open
# Plugins → Add plugin → /path/to/dsh-bizsim-pack-0.3.0.tgz
```

After the pack is installed, write the deployment record and profile defaults
(this does not install again):

```sh
bsim setup --profile bizsim --workspace ~/projects/acme
```

CLI automation is web-only: `dsh plugin --profile bizsim add <spec>` (never
`--profile desktop`). A CLI install needs a profile restart. `--dump-config`
does not import modules; a real launch is the proof (no `did not activate`).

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
## What it does
1. **BP intake** — extract claims, numbers, assumptions, and gaps.
2. **Simulation Basis** — a `B-*` ledger of what may be used, how, and with
   which limits.
3. **Scenario model** — a deterministic driver tree and base/upside/downside
   scenarios; no probability distributions in v1.
4. **Team + panel + red team** — analysis over DSH Agent Teams, independent
   panel verdicts, adversarial failure modes.
5. **Decision brief** — evidence-bound `FINAL.md`, with dissent and open gaps.
## Layout
See [AGENTS.md](AGENTS.md) for the full layout and rules. Short version:

- `vendor/dsh/` — pinned DSH submodule (run `git submodule update --init --recursive` first)
- `packages/bizsim-pack/` — the only publish unit: presets, skills, scaffold,
  `bsim` CLI, host half, cockpit client
- `_dist/` — generated handoff: tarball (ignored) + tracked [安装手册](_dist/安装手册.md)
- `dev/`, `runtime/` — dev environment and the isolated dev home
- `runs/` — this repository's own dev run set (`bsim list --workspace .`)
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

The Web surface for development:

```sh
pnpm dsh plugin --profile bizsim add link:./packages/bizsim-pack
pnpm dsh --profile bizsim --port 3132 --no-open
```

Always pass a non-3080 `--port` (3080 is the global GUI and out of bounds); see
[guides/63-dev-environment.md](docs/guides/63-dev-environment.md).
## Design
Start at [docs/00-index.md](docs/00-index.md), then:

- [docs/design/10-architecture.md](docs/design/10-architecture.md)
- [docs/design/20-roles.md](docs/design/20-roles.md)
- [docs/design/30-simulation-method.md](docs/design/30-simulation-method.md)
- [docs/design/50-run-state.md](docs/design/50-run-state.md)
- [docs/design/80-case-data.md](docs/design/80-case-data.md) — where every fact lives
- [plugin-as-product research](_backlog/_archive/research/2026-11-01-plugin-as-product/README.md) — the model and its landing order
## Non-goals (v1)
No forecast, no automatic decision, no Monte Carlo, no audit/legal/tax opinion.
