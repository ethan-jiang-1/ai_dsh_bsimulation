---
topic: bizsim-harness-gap
intent: systematic gap inventory, goal review, and candidate issues
---

# Research program: BizSim-on-DSH vs the old Harness

> Status: research (non-authoritative), started 2026-10-23.
> Question: what did the old `<old-harness>` and the DSH deep-research model
> teach that this repo has not yet absorbed, and which of those gaps should
> become issues?

## Why this program exists

The repo already has a working DSH-native product: BP intake, Basis, scenarios,
panel, PEV, FINAL, trace, and a real page probe. The old Harness had a much
longer governance and knowledge history. We are not copying it; we are deciding
what a **new project** should learn from it, and what it should deliberately
leave behind.

The archived blueprint already recorded the first decision:
[`_backlog/_archive/research/2026-10-21-dsh-bizsim-plugin-blueprint.md`](../../../_archive/research/2026-10-21-dsh-bizsim-plugin-blueprint.md).
It says: keep Basis, D-ID, scenarios, candidate minimum, FINAL provenance,
HITL, run bundle, bounded web acquisition, hard stop, GOAL fields, and a pure
calculator; drop the 14k-line charter/ops layer, the 10-node graph, the
multi-tenant project runtime, operation ids, and schema migration.

This program checks whether that “keep” list actually landed, looks for gaps the
blueprint missed, and turns the result into a small set of candidate issues.

## Files

| File | What it answers |
|---|---|
| [inventory.md](inventory.md) | The full concept-by-concept gap map, including what is already landed and what is deliberately refused. |
| [project-goals.md](project-goals.md) | Is the product goal itself missing anything (advisory mode, execution/retro, multi-run, non-BP inputs)? |
| [borrowings.md](borrowings.md) | What to borrow from the old Harness and from `<local-research>`, and what to refuse. |
| [candidates/](candidates/) | Eleven candidate drafts (ten technical + one product-scope decision). They are **research candidates**, not live issues. |

## Candidate issues (not promoted)

| # | Candidate | Theme | Priority |
|---|---|---|---|
| 1 | [Run identity / record / index](candidates/2026-10-22-run-identity-and-index.md) | continuation | P1 |
| 2 | [Source ledger & sensitivity](candidates/2026-10-22-source-ledger-and-handling.md) | evidence/safety | P1 |
| 3 | [Human control path](candidates/2026-10-22-h0-h1-decision-frame.md) | governance | P1 |
| 4 | [D-ID / FINAL settlement](candidates/2026-10-22-did-acceptance-and-final-provenance.md) | settlement | P1 |
| 5 | [Artifact iteration / PEV binding](candidates/2026-10-22-artifact-iteration-binding.md) | staleness | P1 |
| 6 | [Failure / rerun surface](candidates/2026-10-22-failure-and-rerun-surface.md) | control | P2 |
| 7 | [Bounded public research](candidates/2026-10-22-bounded-public-research.md) | acquisition | P2 |
| 8 | [Candidate plan minimum](candidates/2026-10-22-candidate-plan-minimum.md) | plan quality | P2 |
| 9 | [Deterministic calculator](candidates/2026-10-22-deterministic-calculator.md) | numerics | P2 |
| 10 | [Project baseline decision](candidates/2026-10-22-project-baseline-decision.md) | architecture | P3/decision |
| 11 | [Product scope decision](candidates/2026-10-22-product-scope-decision.md) | product goal | P3/decision |

## Promotion gate

A candidate becomes an issue only when all are true:

1. the problem is still observable in the current repo, not only in the old one;
2. the scope has an owner capability and a finite change map;
3. acceptance can be observed (test, gate, probe, or a named human review);
4. a human has reviewed the candidate and agrees it is worth doing now;
5. the candidate body is still accurate after the review.

Promotion is a `git mv` to `_backlog/issues/`, removal of the
`Research candidate` banner, and a `pnpm openspec:check`. Do not keep two copies.

## What this program does not do

- It does not edit product code, specs, or gates.
- It does not re-open already-landed decisions (Basis field semantics, FINAL
  headings, trace gate provenance, panel content).
- It does not add a new authority layer. `CHARTER.md`, `openspec/specs/`, and
  `_backlog/issues/` remain the owners.

## Open decisions

- Which wave first: identity/source/human-control (P1) or a narrower pair?
- Is the product goal still “decision brief only”, or does it include plan
  execution/retro and an advisory mode? See [project-goals](project-goals.md).
- Is the flat `runs/<slug>` model final, or is a light project baseline worth
  building? See [project-baseline](candidates/2026-10-22-project-baseline-decision.md).

## See also

- [Research index](../../README.md)
- [Old blueprint](../../../_archive/research/2026-10-21-dsh-bizsim-plugin-blueprint.md)
- [CHARTER](../../../../CHARTER.md)
