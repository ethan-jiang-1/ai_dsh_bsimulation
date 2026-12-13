# BizSim on DSH — Architecture & Engineering Backbone

> Read when: you need the system's core architecture, code maps, or where a fact lives; start here after [AGENTS](../AGENTS.md).

```text
DSH Host (vendor/dsh/, read-only)   ──►  session / tools / subagent / present / client slots
  ▲  mounts & injects
BizSim Pack (packages/bizsim-pack/) ──►  presets / skills / bsim CLI / host routes / client UI
  ▲  installed into
Profile (dsh --profile bizsim)      ──►  user-owned launch composition
  ▼  acts on
Workspace (<project>/runs/case-*/)  ──►  state.json (bsim-only) + Markdown/JSON case artifacts
```

**Core reading (three docs):** [architecture/overview](architecture/overview.md) (layering & boundaries) → [distribution/contract](distribution/contract.md) (six-axis delivery) → [engineering/dev-loop](engineering/dev-loop.md) (how changes land).

## Code maps (where implementation lives)

| Area | Entry map |
|---|---|
| Host half, pure libs, gates | [packages/bizsim-pack/src/README.md](../packages/bizsim-pack/src/README.md) |
| Product CLI (`bsim` verbs) | [packages/bizsim-pack/scripts/bsim/README.md](../packages/bizsim-pack/scripts/bsim/README.md) |
| Cockpit client module graph | [packages/bizsim-pack/src/client/README.md](../packages/bizsim-pack/src/client/README.md) |
| Pack manifest & public overview | [packages/bizsim-pack/README.md](../packages/bizsim-pack/README.md) |
| Maintenance & verification faces | [checks](../checks/README.md) (judge) · [probes](../probes/README.md) (show) · [tools](../tools/README.md) (operate) · [tests](../tests/README.md) (oracle) |

## Directory map

- **[glossary.md](glossary.md)** — BizSim domain terms, distribution vocabulary, and retired-word register (checked by `terms`).
- **`architecture/`** — How the product works:
  - [overview](architecture/overview.md) — DSH-first layering, workspace/run-set/session split, vendor strategy, non-goals
  - [roles-and-pev](architecture/roles-and-pev.md) — Lean roster, fixed subagent tools, PEV v2 lanes
  - [simulation-method](architecture/simulation-method.md) — BP intake → Basis (`B-*`/`SRC-*`) → driver tree → scenarios → D-IDs → brief
  - [run-state](architecture/run-state.md) — phase state machine, human checkpoints, gate matrix, `state.json` schema
  - [data-and-storage](architecture/data-and-storage.md) — per-fact data card (owner, authority, retention, uninstall)
  - [artifact-grammar](architecture/artifact-grammar.md) — single-channel Markdown grammar & write rules (`G1`–`G21`)
  - [cockpit](architecture/cockpit.md) & [cockpit-copy](architecture/cockpit-copy.md) — read-only projection, host routes, UI surfaces, bilingual boundary
  - [traces-and-feedback](architecture/traces-and-feedback.md) — DSH session log, present receipts, derived `TRACE.md`
- **`distribution/`** — How the pack is packaged, installed, released, and run:
  - [contract](distribution/contract.md) & [pack-conformance](distribution/pack-conformance.md) — six-axis delivery contract & plugin publish checks
  - [release](distribution/release.md) — versioning, tags, tarball handoff, market index
  - [standalone](distribution/standalone.md) & [run-playbook](distribution/run-playbook.md) — standalone deployment & operator runbook
- **`engineering/`** — How the repo is developed, tested, and judged:
  - [dev-loop](engineering/dev-loop.md) — inner loop, gate tiers, intent carriers, closeout
  - [dev-environment](engineering/dev-environment.md) & [plugin-authoring](engineering/plugin-authoring.md) — isolated `DSH_HOME`, dev GUI, patch/preset rules
  - [repo-hygiene](engineering/repo-hygiene.md) & [code-discipline](engineering/code-discipline.md) — tracked vs local rules, the frozen root layout registry, language & anti-bloat standards
  - [customization-architecture](engineering/customization-architecture.md) — immutable governance kernel vs five orthogonal surfaces + task SOPs ([industry profile](engineering/sop-add-industry-profile.md), [formula/gate](engineering/sop-add-formula-or-gate.md), [simulation method](engineering/sop-add-simulation-method.md))
  - [testing](engineering/testing.md), [evaluation](engineering/evaluation.md), [surfaces](engineering/surfaces.md) — lanes/mutants, L0–L4 faces, `checks`/`probes`/`tools` contract
- **`reference/`** — Lookup ledgers (not narrative reading):
  - [spec-trace](reference/spec-trace.md) — requirement → proof table (1:1 with `openspec/specs/`)
  - [surface-redirects](reference/surface-redirects.md) — retired maintenance paths → current paths (incl. retired decision-ledger pointers)
  - [extension-catalog.generated](reference/extension-catalog.generated.md) — source-generated inventory of presets, skills, formulas, gates, CLI verbs, and Cockpit slots (`pnpm catalog:gen`)

## Quick routing

| Question | Read |
|---|---|
| What is this project? | [README](../README.md) |
| How do I work in this repo? | [AGENTS](../AGENTS.md) · [CHARTER](../CHARTER.md) · [CONTEXT-MAP](../CONTEXT-MAP.md) |
| How does a card become an OpenSpec change and archive? | [openspec/AGENTS](../openspec/AGENTS.md) · [issues-to-openspec](../openspec/methods/issues-to-openspec.md) · [bug-fix](../openspec/methods/bug-fix.md) |
| Which routes are explicitly rejected / forbidden? | [openspec/rejected](../openspec/rejected/README.md) (`R-NNN` per domain) |
| Which deferred decisions can re-open? | [openspec/triggers](../openspec/triggers.md) |
| How do I see the real page or a real turn? | Keyless: `node probes/e2e/dsh-page.ts` (auto-discovers `dsh` on `PATH`, or `--dsh-bin /path/to/dsh`); turn: `node probes/e2e/session.ts` |
| How do I start the plugin and hand over a URL? | [dev-environment — Launch protocol](engineering/dev-environment.md#launch-protocol-agents) |
| How does a recipient install the pack? | [README#install](../README.md#install-in-five-minutes) · [`_dist/安装手册.md`](../_dist/安装手册.md) |
| How do I read the OpenSpec archive? | [STATUS.md](../openspec/changes/archive/STATUS.md) · [INDEX.md](../openspec/changes/archive/INDEX.md) (`pnpm openspec:index`) |
| How do I customize or extend BizSim (industry, formula, gate, method)? | [customization-architecture](engineering/customization-architecture.md) · [extension-catalog.generated](reference/extension-catalog.generated.md) |

## Layers

| Layer | Carrier | Authority |
|---|---|---|
| Host | `vendor/dsh/` | read-only; mechanism source |
| Pack | `packages/bizsim-pack/` | code/config/presets/skills/scaffold |
| Behavior contract | `openspec/specs/` (`changes/` while active) | **authoritative** when documents disagree |
| Rejected routes & guardrails | `openspec/rejected/` (`R-NNN` per domain) | **authoritative** for evaluated rejected routes & forbidden seams |
| Governance & methods | `openspec/policies/`, `openspec/methods/`, `openspec/triggers.md` | process rules & re-open conditions |
| Architecture & guides | `docs/` (this tree) | derived explanation; must match specs |
| Intent exploration | `_backlog/` (`issues/`, `bugs/`, `research/`) | non-authoritative; never cited as authority by `docs/` |
| Evidence | `tests/`, `checks/`, `probes/`, `snapshots/` | proof, not prose |
| Product data | `<workspace>/runs/case-<slug>/` | runtime, gitignored |

**Precedence:** `openspec/specs/` is normative for behavior. A document in `docs/` explains it and must not disagree; when they do, the spec wins and the doc is a bug. `docs/` never depends on `_backlog/`.

## See also

- The invariant index: [CHARTER](../CHARTER.md)
- Where each term lives: [glossary](glossary.md)
- The OpenSpec bridge: [issues-to-openspec](../openspec/methods/issues-to-openspec.md)
