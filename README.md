# BizSim on DSH

A DSH-native plugin that turns a business plan (BP) into a governed what-if
simulation, an independent expert panel, and a decision brief. Humans keep the
business decision.

## Status

> **Status: P1/P2 framework, flow tooling, and distribution closeout in place.**
> The host submodule, pack, Lean presets, workspace templates, `bsim` CLI and
> gates, trace/feedback, a one-command page-turn probe, the read-only cockpit
> (host projection + client tab), and the OpenSpec bridge (`openspec:check`,
> `openspec:new`, `openspec:index`, `openspec:audit`, `backlog:status`,
> `backlog:move`) are in place. The pack now has a tarball artifact contract and
> keyless clean-profile smoke, v10 case identity/relocatable entry/`closed_unpublished`,
> and standalone `bsim setup`/`doctor` for a copied pack. 0.1.6 lands the
> FAQ 26 data model: a canonical data card, a case root outside the DSH home,
> `bsim doctor --data`/`clean`, a portable present receipt, a per-profile setup
> registry, schema-based `accept-pack`/`migrate-case`, a verifiable case export
> (USTAR + manifest), and archive/restore/purge with an audit row. Real-model fixture runs
> have been observed. The installed npm DSH `0.2.1-rc.3` has also mounted the
> pack on the real Web page and completed Lead-preset turns against a standalone
> case ([evidence](_backlog/_archive/research/2026-10-27-npm-dsh-page-turns/2026-10-27-npm-dsh-page-turns.md)).
> Open: the Agent Team H1 adjudication (human) and npm publish. A clean
> single-session L4 observation now exists
> ([evidence](_backlog/_archive/research/2026-10-28-l4-clean-single-session/2026-10-28-l4-clean-single-session.md)):
> one Lead session drove a synthetic BP from H0 to closed with simulated-operator
> HITL, present, publish, and trace PASS. P3a also has a repeatable real-DSH page
> gate (`pnpm test:page:dsh`, no model); P3b covers the client document in real
> Chrome. This block is the only status statement; other docs link here.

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
pnpm export-dist    # _dist/ tarball + generated install manual
```

Install handoff: [`_dist/安装手册.md`](_dist/安装手册.md).

Full host/client artifacts (client UI or a clean profile install) need the vendor
tree's own devDependencies; the build uses the vendored toolchain and native addon:

```sh
pnpm --dir vendor/dsh install
bash dev/vendor-build.sh
```

The client bundle step is currently blocked in this environment
([dev/README](dev/README.md)); a dev home with a prebuilt
`vendor/dsh/apps/web/dist` can still run the page probes. To exercise an
installed npm DSH instead, pass `--dsh-bin "$(command -v dsh)" --no-overlays`
to the e2e probes.

The BizSim Web surface is a dev profile. Source `dev/env.sh`, create the profile
once in the dev home, then start it:

```sh
source dev/env.sh
pnpm dsh plugin --profile bizsim add link:./packages/bizsim-pack
pnpm dsh --profile bizsim --port 3132 --no-open   # prints its token URL
```

Always pass a non-3080 `--port` (the vendor default is 3080, which is the global
GUI and out of bounds); pick a free one if 3132 is taken. See
[guides/63-dev-environment.md](docs/guides/63-dev-environment.md).

## Layout

See [AGENTS.md](AGENTS.md) for the full layout and rules. The short version:

- `vendor/dsh/` — pinned DSH submodule (run `git submodule update --init --recursive` first)
- `packages/bizsim-pack/` — the only publish unit
- `dev/`, `runtime/`, `runs/` — dev environment, dev home, product case data
  (`runs/case-<slug>/`; `bsim list` / `bsim index` are the workspace views)
- `_backlog/`, `openspec/`, `docs/` — intent, contract, current documentation

## Design

Start at [docs/00-index.md](docs/00-index.md), then:

- [docs/design/10-architecture.md](docs/design/10-architecture.md)
- [docs/design/20-roles.md](docs/design/20-roles.md)
- [docs/design/30-simulation-method.md](docs/design/30-simulation-method.md)
- [docs/design/50-run-state.md](docs/design/50-run-state.md)

## Non-goals (v1)

No forecast, no automatic decision, no Monte Carlo, no audit/legal/tax opinion.
