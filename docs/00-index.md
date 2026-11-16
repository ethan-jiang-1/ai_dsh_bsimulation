# 00-index — where each fact lives

> Read when: you need to know where a fact lives; start here after AGENTS.

## Read first

| Question | Read |
|---|---|
| What is this project? | [README](../README.md) |
| How do I work in this repo? | [AGENTS](../AGENTS.md) |
| How do I choose the evidence for a change, or add a suite? | [testing](testing.md) — lanes, change-class table, four rules |
| Which maintenance entry is a gate, which only reports, and which writes? | [surface-contract](surface-contract.md) — `checks/`=judge, `probes/`=show, `tools/`=operate; each root says what it holds and refuses |
| An archived change names a path that no longer exists | [surface-redirects](surface-redirects.md) — retired path → current path |
| What are the non-negotiables? | [CHARTER](../CHARTER.md) |
| Which vocabulary is which? | [CONTEXT-MAP](../CONTEXT-MAP.md) |
| Product terms | [CONTEXT.md](CONTEXT.md) |
| How to change and verify | [guides/60-dev-loop.md](guides/60-dev-loop.md) |
| How do I start the isolated dev GUI and keep dev runs isolated? | [guides/63-dev-environment.md](guides/63-dev-environment.md) |
| What belongs in git and what stays local? | [guides/64-repo-hygiene.md](guides/64-repo-hygiene.md) |
| How do I see the real page and a real turn? | Keyless real host: `DSH_BIN="$(type -P dsh)" node probes/e2e/dsh-page.mjs`; real turn: `node probes/e2e/session.mjs` ([README](../probes/e2e/README.md)); model-free page replay: `probes/e2e/page-replay.mjs` |
| How many OpenSpec changes does this issue need? | [`_backlog/methods/issues-to-openspec.md`](../_backlog/methods/issues-to-openspec.md) |
| How does a card become a change and get archived? | [AGENTS](../AGENTS.md#workflow) + [`_backlog/AGENTS.md`](../_backlog/AGENTS.md) + [`openspec/AGENTS.md`](../openspec/AGENTS.md) |
| Is the intent → contract bridge healthy? | `pnpm openspec:check` |
| Which change shape is current? | `openspec/schemas/bizsim/` + [`openspec/AGENTS.md`](../openspec/AGENTS.md) |
| How do I read the archive? | [STATUS.md](../openspec/changes/archive/STATUS.md) first (eras, supersessions, load-bearing history); query [INDEX.md](../openspec/changes/archive/INDEX.md) (`pnpm openspec:index`) |
| I need one run-protocol requirement, not the whole spec | [design/15-run-protocol-map.md](design/15-run-protocol-map.md) |
| Which deferred decisions can re-open? | [_backlog/triggers.md](../_backlog/triggers.md) |
| Where does a decision's home link point? | [home.md](home.md) — one route per decision; [decisions.md](decisions.md) is the ledger |
| Which tests or gates prove the repo? | [tests/README](../tests/README.md) + [checks/README](../checks/README.md) |
| What "done" means | [evaluation.md](evaluation.md) |
| How do I cut a release? | [guides/65-release.md](guides/65-release.md) |
| How does a recipient install the pack? | [README#install](../README.md#install-in-five-minutes) for the shortest path; [`_dist/安装手册.md`](../_dist/安装手册.md) for the complete manual |
| How do I start the pack in its own environment? | [guides/66-standalone.md](guides/66-standalone.md) |
| How does the pack conform to DSH publish/data rules? | [guides/67-dsh-pack-conformance.md](guides/67-dsh-pack-conformance.md) |
| How is the delivery composed, installed, started and retired? | [guides/68-distribution.md](guides/68-distribution.md) |
| Where does a run/deployment fact live, and what does uninstall leave? | [design/80-case-data.md](design/80-case-data.md) + `bsim doctor --data` |
| Which test proves which requirement? | [spec-trace.md](spec-trace.md) |

## Layers

| Layer | Carrier | Authority |
|---|---|---|
| Host | `vendor/dsh/` | read-only; mechanism source |
| Pack | `packages/bizsim-pack/` | code/config |
| Behavior contract | `openspec/specs/` | **authoritative** when documents disagree |
| Change shape | `openspec/schemas/bizsim/` | template + gate; active changes are v2 |
| Explanation | `docs/design/` + `docs/guides/` | derived; must match the specs |
| Pending contract | `openspec/changes/` | authoritative while active |
| Archive history | `openspec/changes/archive/` | history; read `STATUS.md`; `INDEX.md` is generated |
| Intent / analysis | `_backlog/` | non-authoritative |
| Decisions | `openspec/changes/<id>/design.md` + [decisions.md](decisions.md) | rationale / index |
| Evidence | `tests/`, `checks/`, `probes/`, `snapshots/` | proof, not prose |
| Product data | `<workspace>/runs/case-<slug>/` | runtime, gitignored |

## Design docs

- [10-architecture.md](design/10-architecture.md) — pack → profile → workspace layering, session binding, repo shape
- [80-case-data.md](design/80-case-data.md) — the per-fact data card: ownership, deletion, migration (read it before moving a fact)
- [85-artifact-grammar.md](design/85-artifact-grammar.md) — the document grammar every gate reads: rules G1–G20, incidents, and the executor of each
- [15-run-protocol-map.md](design/15-run-protocol-map.md) — run-protocol requirements grouped by concern; read one group, not the whole spec
- [20-roles.md](design/20-roles.md) — Lean roster, fixed workers, PEV v2
- [30-simulation-method.md](design/30-simulation-method.md) — BP → Basis → scenarios → brief
- [40-cockpit.md](design/40-cockpit.md) — cockpit surfaces, host projection, limits
- [45-cockpit-copy.md](design/45-cockpit-copy.md) — Chinese copy rules and brand boundary
- [50-run-state.md](design/50-run-state.md) — phases, `state.json`, `bsim`
- [60-intent-carriers.md](design/60-intent-carriers.md) — which carrier for which intent
- [70-feedback-and-traces.md](design/70-feedback-and-traces.md) — feedback, DSH session trace, gate log, derived TRACE

## Guides

- [60-dev-loop.md](guides/60-dev-loop.md)
- [61-run-playbook.md](guides/61-run-playbook.md)
- [62-plugin-authoring.md](guides/62-plugin-authoring.md)
- [63-dev-environment.md](guides/63-dev-environment.md)
- [64-repo-hygiene.md](guides/64-repo-hygiene.md)
- [65-release.md](guides/65-release.md)
- [66-standalone.md](guides/66-standalone.md)
- [67-dsh-pack-conformance.md](guides/67-dsh-pack-conformance.md)
- [68-distribution.md](guides/68-distribution.md)

No hand-written `INDEX.md` files in `docs/` subdirectories: this page is the
map; each `docs/` document links its neighbours in a final `## See also` block.
The archive has one reading surface,
[`openspec/changes/archive/STATUS.md`](../openspec/changes/archive/STATUS.md)
(eras, supersessions, process-only records, load-bearing history), and one
generated query surface,
[`openspec/changes/archive/INDEX.md`](../openspec/changes/archive/INDEX.md):
the index is derived by `pnpm openspec:index` and checked for staleness, not
hand-edited.

**Precedence:** `openspec/specs/` is normative for behavior. A design doc or guide
explains it and must not disagree; when they do, the spec wins and the doc is a
bug. `_backlog/` never outranks either.

## History

Review snapshots are history, not onboarding. They are **dated judgments**: a
grade in one describes the day it ran, is not re-verified by any gate, and is
re-measured before anyone quotes it. An open review is a live research thread
under [`_backlog/research/`](../_backlog/research/README.md); a finished one moves
whole to [`_backlog/_archive/research/`](../_backlog/_archive/research/README.md).
Read neither before the current contracts, and never treat a review's verdict as
the repository's state.

The archive has a reading map and a query surface, not a second authority:
[`STATUS.md`](../openspec/changes/archive/STATUS.md) names the eras, supersessions,
process-only records, and load-bearing history;
[`INDEX.md`](../openspec/changes/archive/INDEX.md) lists capability,
added/modified/removed counts, why, and decision line for every archived change.
The changes before `shape-v2-closeout` (2026-10-24) are shape v1
(`Routing.level`); active changes are v2 (`Routing.class`). The archive is not
re-graded; D51 records the boundary.

The research program that produced the old-harness gap map, project-goal review,
and the promoted issue set closed on 2026-10-23: the
[BizSim-on-DSH gap program](../_backlog/_archive/research/bizsim-harness-gap/gap-analysis.md).
Its eleven candidates were promoted to `_backlog/issues/` on 2026-10-23; the
[sequencing note](../_backlog/_archive/research/bizsim-harness-gap/sequencing.md)
records the landing order and the resolved forks. Research here is not authority.

## See also

- The invariant index: [CHARTER](../CHARTER.md)
- The bridge: [issues-to-openspec](../_backlog/methods/issues-to-openspec.md)
