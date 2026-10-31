# BizSim on DSH

A DSH-native **product profile**: start it, point it at your project folder, and
it turns a business plan (BP) into a governed what-if simulation, an independent
expert panel, and a decision brief — written into that folder. Humans keep the
business decision.

## What "product" means here

```text
① the pack       presets · skills · run templates · bsim CLI · cockpit client   read-only
② the profile    dsh --profile bizsim, its bundle roster, its setup record       disposable
③ your workspace your project directory; <workspace>/runs/ is all BizSim writes
```

The plugin's whole surface ships inside the pack. The only thing it creates in
your project is **`runs/`**: one folder per question (`runs/case-<slug>/`), with
its inputs, basis, scenarios, panel verdicts, and `deliverables/FINAL.md` inside.
Nothing else in your project is created, edited, or deleted.

## Status

> **Status: workspace product model landed in code; page entry and the install
> manual are the remaining closeout.** `bsim setup --workspace`, `bsim init
> --workspace`, `bsim list/index`, `bsim adopt`, `bsim start`, the host
> session→run binding (`POST /bizsim/session/enter`), and the read-route workspace
> resolution are implemented and tested. The cockpit's first-run picker and home
> grouping (change `workspace-entry`) and this README's companion install manual
> (`workspace-launch`) are still open; the journey card's human L4 walkthrough is
> re-baselined onto the new entry. This block is the only status statement;
> other docs link here.

## Quick start

```sh
# install the bundle into a web profile (release tarball or link)
dsh --profile bizsim --from-default-profile web --dump-config
DSH_HOME="$DSH_HOME" dsh plugin --profile bizsim add /path/to/dsh-bizsim-pack-<version>.tgz

# point it at a project and start the Web surface
bsim setup --home "$DSH_HOME" --profile bizsim --workspace ~/projects/acme
bsim start --workspace ~/projects/acme --port 3132
```

`bsim start` execs the native `dsh --profile bizsim` with
`BSIM_WORKSPACE=<workspace>`, so the page knows where the project is. Without a
workspace it still starts and the page asks for one.

One review:

```sh
bsim init --workspace ~/projects/acme --bp ./acme-bp.md --type decision_review \
  --question "East-China DC: build now or phase it?"
bsim list --workspace ~/projects/acme
```

Old case roots stay readable: `bsim adopt /old/cases/case-x --workspace ~/projects/acme`
copies a legacy run in (and leaves the source alone).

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
- `packages/bizsim-pack/` — the only publish unit: presets, skills, run templates,
  `bsim` CLI, host half, cockpit client
- `_dist/` — generated handoff: tarball (ignored) + tracked [安装手册](_dist/安装手册.md)
- `dev/`, `runtime/` — dev environment and the isolated dev home
- `runs/` — this repository's own dev workspace run set (`bsim list` from the root)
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
- [workspace program](_backlog/research/2026-11-01-workspace-as-product/landing-plan.md) — the model and its landing order

## Non-goals (v1)

No forecast, no automatic decision, no Monte Carlo, no audit/legal/tax opinion.
