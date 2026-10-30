---
topic: bizsim-harness-gap
intent: systematic gap inventory, goal review, and promoted issues
---

# Research program: BizSim-on-DSH vs the old Harness

> Status: research (non-authoritative), started 2026-10-23; closed 2026-10-23.
> Question: what did the old `<old-harness>` and the DSH deep-research model
> teach that this repo has not yet absorbed, and which of those gaps should
> become issues?
>
> Outcome: eleven candidates were promoted to `_backlog/issues/` on 2026-10-23;
> the [sequencing note](sequencing.md) records the resolved forks and the
> landing order. All 12 cards (11 gap issues + cockpit) are `已结` and the
> [landing plan](landing-plan.md) records the evidence; the program is closed.

## Why this program exists

The repo already has a working DSH-native product: BP intake, Basis, scenarios,
panel, PEV, FINAL, trace, and a real page probe. The old Harness had a much
longer governance and knowledge history. We are not copying it; we are deciding
what a **new project** should learn from it, and what it should deliberately
leave behind.

The archived blueprint already recorded the first decision:
[`_backlog/_archive/research/2026-10-21-dsh-bizsim-plugin-blueprint/2026-10-21-dsh-bizsim-plugin-blueprint.md`](../2026-10-21-dsh-bizsim-plugin-blueprint/2026-10-21-dsh-bizsim-plugin-blueprint.md).
It says: keep Basis, D-ID, scenarios, candidate minimum, FINAL provenance,
HITL, run bundle, bounded web acquisition, hard stop, GOAL fields, and a pure
calculator; drop the 14k-line charter/ops layer, the 10-node graph, the
multi-tenant project runtime, operation ids, and schema migration.

This program checked whether that “keep” list actually landed, looked for gaps the
blueprint missed, and turned the result into a set of issues.

## Files

| File | What it answers |
|---|---|
| [inventory.md](inventory.md) | The full concept-by-concept gap map, including what is already landed and what is deliberately refused. |
| [project-goals.md](project-goals.md) | Is the product goal itself missing anything (advisory mode, execution/retro, multi-run, non-BP inputs)? |
| [borrowings.md](borrowings.md) | What to borrow from the old Harness and from `<local-research>`, and what to refuse. |
| [sequencing.md](sequencing.md) | The resolved forks, the dependency spine, the landing order, the legacy policy, and the ready/done rules. |
| [landing-plan.md](landing-plan.md) | The execution queue, per-issue loop, wave verification, commit policy, and no-question/stop rules. |

## Promoted issues

The eleven candidates are live issues. The order below is the landing order from
[sequencing.md](sequencing.md); the `毕业门` stays `未过` until the named change
exists (the two decision issues are `已过` and `已结` because they have no change).

| # | Issue | Theme | Capability | Changes |
|---|---|---|---|---|
| I0a | [Product scope decision](../../issues/2026-10-22-product-scope-decision.md) | product goal | docs/decisions + triggers | 0 |
| I0b | [Project baseline decision](../../issues/2026-10-22-project-baseline-decision.md) | architecture | docs/decisions + triggers | 0 |
| I1 | [Run identity / record / index](../../issues/2026-10-22-run-identity-and-index.md) | continuation | `run-protocol` | 1 |
| I2 | [Source ledger & sensitivity](../../issues/2026-10-22-source-ledger-and-handling.md) | evidence/safety | `simulation-basis` | 1 |
| I3 | [Human control path](../../issues/2026-10-22-h0-h1-decision-frame.md) | governance | `run-protocol` + `simulation-basis` | 2 |
| I4 | [Artifact iteration / PEV binding](../../issues/2026-10-22-artifact-iteration-binding.md) | staleness | `run-protocol` | 1 |
| I5 | [D-ID / FINAL settlement](../../issues/2026-10-22-did-acceptance-and-final-provenance.md) | settlement | `assessment` + `decision-brief` | 1 |
| I6 | [Deterministic calculator](../../issues/2026-10-22-deterministic-calculator.md) | numerics | `scenario-model` | 1 |
| I7 | [Candidate plan minimum](../../issues/2026-10-22-candidate-plan-minimum.md) | plan quality | `candidate-plan` + `run-protocol` delta | 1 |
| I8 | [Failure / rerun surface](../../issues/2026-10-22-failure-and-rerun-surface.md) | control | `run-protocol` | 1 |
| I9 | [Bounded public research](../../issues/2026-10-22-bounded-public-research.md) | acquisition | `run-protocol` + `simulation-basis` delta | 1 |
| I10 | [Client cockpit](../../issues/2026-10-22-client-cockpit.md) (existing) | observation | `cockpit` | 1 |

## Promotion record

All eleven candidates were promoted on 2026-10-23:

1. the problem is still observable in the current repo, not only in the old one;
2. each issue names an owner capability and a finite change map;
3. acceptance is observable (test, gate, probe, or a named human review);
4. the human asked for the complete issue set, so the set is reviewed as a whole;
5. each body was checked against the current code and corrected (the `candidates/`
   copies are gone; there is no second copy).

The `git mv` preserved history; the research banner is removed; the issues carry
the settled decisions and the dependency position. `pnpm openspec:check` owns the
card shape; the change existence check waits for the change, hence
`毕业门: 未过` on the technical issues.

## What this program does not do

- It does not edit product code, specs, or gates.
- It does not re-open already-landed decisions (Basis field semantics, FINAL
  headings, trace gate provenance, panel content).
- It does not add a new authority layer. `CHARTER.md`, `openspec/specs/`, and
  `_backlog/issues/` remain the owners.
- It does not keep the old candidate copies or a second plan.

## Resolved decisions

The four forks are closed; the evidence and the rejected options are in
[sequencing.md](sequencing.md) §1:

- first technical issue: I1 run identity/record, the pilot;
- capabilities: new `assessment`, `candidate-plan`, `cockpit`; research stays in
  `run-protocol` + `simulation-basis`;
- product scope: **A — brief only; flat runs**, with triggers for advisory,
  execution/retro, and non-BP input;
- legacy runs: version-gated, never PASS on an unapplied gate, no migration.

`project-goals.md` keeps the long-form goal analysis; the decision itself lives
in the two decision issues and will be recorded in `docs/decisions.md` at their
0-change landing.

## See also

- [Research index](../../../research/README.md)
- [Old blueprint](../2026-10-21-dsh-bizsim-plugin-blueprint/2026-10-21-dsh-bizsim-plugin-blueprint.md)
- [Sequencing](sequencing.md)
- [Landing plan](landing-plan.md)
- [Issue → OpenSpec](../../../methods/issues-to-openspec.md)
- [CHARTER](../../../../CHARTER.md)
