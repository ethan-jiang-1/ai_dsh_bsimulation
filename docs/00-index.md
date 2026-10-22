# 00-index — where each fact lives

> Read when: you need to know where a fact lives; start here after AGENTS.

## Read first

| Question | Read |
|---|---|
| What is this project? | [README](../README.md) |
| How do I work in this repo? | [AGENTS](../AGENTS.md) |
| What are the non-negotiables? | [CHARTER](../CHARTER.md) |
| Which vocabulary is which? | [CONTEXT-MAP](../CONTEXT-MAP.md) |
| Product terms | [CONTEXT.md](CONTEXT.md) |
| How to change and verify | [guides/60-dev-loop.md](guides/60-dev-loop.md) |
| How do I keep dev runs isolated from the global DSH? | [guides/63-dev-environment.md](guides/63-dev-environment.md) |
| How do I see the real page and a real turn? | `node probes/e2e/session.mjs` ([README](../probes/e2e/README.md)) |
| How many OpenSpec changes does this issue need? | [`_backlog/methods/issues-to-openspec.md`](../_backlog/methods/issues-to-openspec.md) |
| Is the intent → contract bridge healthy? | `pnpm openspec:check` |
| Which deferred decisions can re-open? | [_backlog/triggers.md](../_backlog/triggers.md) |
| Which tests or gates prove the repo? | [tests/README](../tests/README.md) + [checks/README](../checks/README.md) |
| What "done" means | [evaluation.md](evaluation.md) |
| Which test proves which requirement? | [spec-trace.md](spec-trace.md) |

## Layers

| Layer | Carrier | Authority |
|---|---|---|
| Host | `vendor/dsh/` | read-only; mechanism source |
| Product | `packages/bizsim-pack/` | code/config |
| Behavior contract | `openspec/specs/` | **authoritative** when documents disagree |
| Explanation | `docs/design/` + `docs/guides/` | derived; must match the specs |
| Pending contract | `openspec/changes/` | authoritative while active |
| Intent / analysis | `_backlog/` | non-authoritative |
| Decisions | `openspec/changes/<id>/design.md` + [decisions.md](decisions.md) | rationale / index |
| Evidence | `tests/`, `checks/`, `probes/`, `snapshots/` | proof, not prose |
| Product data | `runs/<slug>/` | runtime, gitignored |

## Design docs

- [10-architecture.md](design/10-architecture.md) — DSH-first layering, repo shape
- [20-roles.md](design/20-roles.md) — Lean roster, Agent Team, PEV v2
- [30-simulation-method.md](design/30-simulation-method.md) — BP → Basis → scenarios → brief
- [40-cockpit.md](design/40-cockpit.md) — UI, deferred to P5
- [50-run-state.md](design/50-run-state.md) — phases, `state.json`, `bsim`
- [60-intent-carriers.md](design/60-intent-carriers.md) — which carrier for which intent
- [70-feedback-and-traces.md](design/70-feedback-and-traces.md) — feedback, DSH session trace, gate log, derived TRACE

## Guides

- [60-dev-loop.md](guides/60-dev-loop.md)
- [61-run-playbook.md](guides/61-run-playbook.md)
- [62-plugin-authoring.md](guides/62-plugin-authoring.md)
- [63-dev-environment.md](guides/63-dev-environment.md)

No `INDEX.md` files in subdirectories: this page is the map; each `docs/`
document links its neighbours in a final `## See also` block.

**Precedence:** `openspec/specs/` is normative for behavior. A design doc or guide
explains it and must not disagree; when they do, the spec wins and the doc is a
bug. `_backlog/` never outranks either.

## History

Review snapshots are history, not onboarding. The latest seven-dimension review
is the [fresh-agent sweep](../_backlog/_archive/research/reviews/2026-10-22-fresh-agent-sweep.md);
it is evidence, not authority. All landed reviews live in
`_backlog/_archive/research/`; do not read them before the current contracts.

The active research program — old-harness gap map, project-goal review, and the
promoted issue set — is the
[BizSim-on-DSH gap program](../_backlog/_archive/research/programs/bizsim-harness-gap/README.md).
Its eleven candidates were promoted to `_backlog/issues/` on 2026-10-23; the
[sequencing note](../_backlog/_archive/research/programs/bizsim-harness-gap/sequencing.md)
owns the landing order and the resolved forks. Research here is not authority.

## See also

- The invariant index: [CHARTER](../CHARTER.md)
- The bridge: [issues-to-openspec](../_backlog/methods/issues-to-openspec.md)
