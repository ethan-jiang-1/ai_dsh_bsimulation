---
topic: bizsim-harness-gap
intent: execution plan for landing the promoted issues through OpenSpec changes
---

# Landing plan — issue by issue

> Status: research, non-authoritative. The issue cards and `openspec/changes/`
> hold the contract; this page is the execution order and the per-issue loop.
> The [sequencing note](sequencing.md) owns the dependency map; this page owns
> the queue.

## Operating rules

- One issue at a time, in the queue below. One change at a time; I3 has two.
- Follow [`_backlog/methods/issues-to-openspec.md`](../../../../methods/issues-to-openspec.md)
  exactly: promote/complete the card, create the change with
  `pnpm openspec:new`, write the delta/design/tasks, red test first, implement,
  verify, archive, close the card.
- No vendor edits. No global DSH writes. `DSH_HOME=runtime/harness-home` for
  every dev command.
- `state.json` remains the only mutable state. The DSH session log remains the
  event source. No second runtime, event store, or authority.
- Every change gets its own commits: open, landing, archive. Never fold two
  changes into one commit.
- Do not ask the user. Resolve from the repo, the pinned `vendor/dsh` source, the
  public DSH docs/ecosystem, or a local probe. If a fact cannot be established,
  record the gap in the change design and use the smallest honest behavior.
- A failed gate is a result, not a reason to weaken the gate. Record what ran.

## Per-issue loop

1. Read the issue, the sequencing row, the owning spec, the current code, and
   the skills/templates that produce the artifact.
2. Create the change:
   `pnpm openspec:new <change-id> --issue <card-stem> [--count N]`.
3. Fill `proposal.md` (Why/What/Capabilities/Impact/Decomposition/Change
   Focus/Approval/Routing), `design.md` (Context/Goals/Non-Goals/Decisions/
   Alternatives/Risks), `tasks.md` (red test first, implementation, docs,
   Delivery Record, Deviation Register), `.openspec.yaml`, and
   `specs/<capability>/spec.md`.
4. Approval: the user's 2026-10-23 instruction is the L2/L3 approval. Record
   `approver: user (direct instruction)`, `date: 2026-10-23`,
   `decision: approved`, `conditions: follow the issue scope and this method`.
5. Set the issue `毕业门: 已过` once the change exists; the gate requires it.
6. Write the failing negative test first. Implement. Update the skill/template
   that produces the artifact, not only the gate.
7. Run `pnpm verify`, `pnpm test`, `pnpm openspec:check`, and the narrow gate or
   probe. Fill the Delivery Record with actual output.
8. `openspec validate <change> --strict`; `openspec archive <change> --yes`;
   `pnpm openspec:audit`.
9. Update the issue `## 落地关联`, `docs/spec-trace.md`, and
   `docs/decisions.md` when the tradeoff is durable. Close the issue with
   `pnpm backlog:move <card> --status 已结 --change <change>`; scan the active
   triggers and record why none fires. Do not archive the card yet: the live
   research index links to it, and the moved card’s relative links would break.
   The program and its closed cards archive together when the last consumer
   closes.
10. Commit the change archive + issue close. Confirm `git status` is clean.

## Queue

| # | Issue | Change(s) | Level | First action |
|---|---|---|---|---|
| I0a | [Product scope](../../../issues/2026-10-22-product-scope-decision.md) | 0-change decision | — | Add D-19 to `docs/decisions.md`, T-007/T-008/T-009 to [`triggers.md`](../../../../triggers.md); keep the README non-goals; close the card. |
| I0b | [Project baseline](../../../issues/2026-10-22-project-baseline-decision.md) | 0-change decision | — | Add D-20; refine T-006; add “new question = new run” to `packages/bizsim-pack/workspace/AGENTS.md`; close the card. |
| I1 | [Run identity/index](../../../issues/2026-10-22-run-identity-and-index.md) | `2026-10-22-run-record-and-index` | L2 | Red tests for `RUN_RECORD.md`, `bsim list/index`, rename warning, legacy skip. |
| I2 | [Source ledger](../../../issues/2026-10-22-source-ledger-and-handling.md) | `2026-10-22-source-ledger-and-handling` | L2 | Red tests for `SRC-*` resolution, secret/restricted, coverage route, digest. |
| I3 | [Human control](../../../issues/2026-10-22-h0-h1-decision-frame.md) | `2026-10-22-human-control-gates`, then `2026-10-22-frame-basis-binding` | L2 | Red tests for `frame_run`, `basis_authorize`, `review_route`; then `frame_ref`. |
| I4 | [Iteration binding](../../../issues/2026-10-22-artifact-iteration-binding.md) | `2026-10-22-artifact-iteration-binding` | L2 | Red tests for headers, active candidate, finite options, `plan_digest`. |
| I5 | [D-ID/FINAL](../../../issues/2026-10-22-did-acceptance-and-final-provenance.md) | `2026-10-22-assessment-did-settlement` | L2 | Red tests for D-ID status/readiness/reviewer and FINAL `outcome_kind`. |
| I6 | [Calculator](../../../issues/2026-10-22-deterministic-calculator.md) | `2026-10-22-deterministic-calculator` | L2 | Unit tests for four formulas; `model.json` gate. |
| I7 | [Candidate minimum](../../../issues/2026-10-22-candidate-plan-minimum.md) | `2026-10-22-candidate-plan-minimum` | L2 | Red tests for `plan_level`, concrete values, `validated` gate, PEV source set. |
| I8 | [Failure/rerun](../../../issues/2026-10-22-failure-and-rerun-surface.md) | `2026-10-22-failure-and-rerun-surface` | L2 | Red tests for block request/decision, rerun archive, feedback route. |
| I9 | [Bounded research](../../../issues/2026-10-22-bounded-public-research.md) | `2026-10-22-bounded-research-batch` | L3 | Guard unit tests for unapproved URL, search deny, phase freeze; plan/result rows. |
| I10 | [Cockpit](../../../issues/2026-10-22-client-cockpit.md) | `2026-10-22-client-cockpit` | L3 | Projection contract test; client slot; page probe. |

I3 is one issue with two changes: create the first change, land it, archive it,
then create the second with the same `--issue` and `--count 2`. Do not create
both before the first lands; the second depends on the frame ids.

I6 may be pulled ahead only if the I2–I5 chain is blocked on an unrelated cause;
it shares no gate or digest. Otherwise keep the queue order.

## Wave verification

| After | Check |
|---|---|
| I1 | `pnpm verify` + `pnpm test` + `pnpm openspec:check`; a fixture `bsim init` + `bsim list`; a legacy fixture reports `legacy`, not PASS. |
| I4 | A fixture run reaches `reviewed` under the new frame/authorization/review gates; a stale header and a wrong-lane PEV fail. |
| I5 | A fixture run closes with FINAL; a reject outcome and a draft-D-ID citation fail; the FINAL-at-reviewed case passes. |
| I7 | A `decision_review` fixture reaches `validated`; a thin plan and a VALIDATE without PLAN fail. |
| I9 | Stubbed guard tests; a live fetch only when an approved URL is actually fetched; report the real observation. |
| I10 | The page probe sees the tab and the projection; no run write. If the dev Web build is unavailable, report the probe limitation instead of claiming the UI. |

## Commit policy

- The issue set/plan commit is separate from any change commit.
- A change’s open commit contains `openspec/changes/<id>/` and the issue
  `毕业门: 已过` flip.
- The landing commit contains the implementation, tests, skill/template/docs,
  and the filled Delivery Record.
- The archive commit contains the archived change and the closed issue. The
  backlog card stays in `_backlog/issues` until the program closes; the whole
  program and its closed cards then move to `_backlog/_archive/` together, so
  the research index never points at a missing card.
- Never commit `runs/`, `runtime/`, secrets, or a global DSH change.

## Stop and no-question policy

- No user questions. If a choice is ambiguous, prefer the option that keeps one
  state writer, one event source, and the current spec owner; record the rejected
  alternative in the change design.
- If a change would require editing `vendor/dsh`, stop that change and create a
  `_backlog/issues/` gap instead.
- If the same blocking condition persists for three goal rounds, mark the goal
  blocked with the concrete condition; do not call uncertainty a blocker.
- A real live fetch/model/page observation is reported only when it actually ran.

## Landing record (2026-10-23)

All eleven gap issues and the cockpit are `已结`; every change is archived:
I0a/I0b are 0-change decisions (D19/D20), I1–I10 landed through
`2026-10-22-run-record-and-index`, `source-ledger-and-handling`,
`human-control-gates`, `frame-basis-binding`, `artifact-iteration-binding`,
`assessment-did-settlement`, `deterministic-calculator`,
`candidate-plan-minimum`, `failure-and-rerun-surface`,
`bounded-research-batch`, and `client-cockpit`.

Evidence at close: `pnpm test` — 281 pass, 0 fail; `pnpm verify` — 9/9 PASS;
`pnpm openspec:check` — PASS; `docs/spec-trace.md` has a proof for every new
requirement; `git status` clean after each change's open/landing/archive
commits. No trigger fired; T-001/T-003/T-004/T-005/T-006/T-007/T-008/T-009
remain the open re-open conditions. The `sample-2-h1-adjudication` card remains
`需要人`; it is a human decision outside this program's 12-card landing set.

## Definition of done

All eleven issues and the cockpit are `已结`; every change is archived;
`pnpm verify`, `pnpm test`, `pnpm openspec:check` are green;
`docs/spec-trace.md` maps every new requirement to a test; `docs/decisions.md`
has the durable decisions; the active triggers were scanned; no vendor edits and
no second state/event source; the final report lists the commits and the
evidence actually observed.

## See also

- [Sequencing](sequencing.md)
- [Program README](README.md)
- [Issue → OpenSpec](../../../../methods/issues-to-openspec.md)
- [OpenSpec config](../../../../../openspec/config.yaml)
- [Spec trace](../../../../../docs/spec-trace.md)
