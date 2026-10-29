# Design

## Context

The existing bridge already defines when an issue may create a change, how to choose 0/1/N changes, and how BizSim proposal/spec/design/task files are shaped. The change is limited to the method's missing content-preparation guidance. The active BizSim schema and its templates remain authoritative for artifact structure; this change adds no runtime behavior or new record type.

## Goals / Non-Goals

**Goals**

- Make the existing issue readiness test actionable without requiring speculative design detail.
- Show how to carry confirmed intent and acceptance through the existing artifacts while preserving one owner per fact.
- Keep consequential uncertainty visible and stop before it becomes an invented requirement.
- Give a short semantic review that complements, rather than duplicates, structural gates.

**Non-Goals**

- Add or change issue states, note lifecycles, approval paths, schemas, templates, gates, capability specs, or implementation workflow.
- Require every issue to contain an exhaustive test matrix or every OpenSpec change to have the same design depth.
- Treat OpenSpec status or validation as semantic approval.

## Decisions

1. **Add guidance to the existing bridge method.** The backlog issue remains the intent and acceptance source; the change artifacts remain the implementation contract. No intermediate Proposed note or parallel carrier is introduced.
2. **Separate readiness from design completion.** Before creating a change, the behavior, scope/non-scope, acceptance means, owner, change boundary, and consequential human choices must be clear. Technical facts are investigated where possible. Only choices that do not alter behavior, scope, approval, or acceptance may remain for `design.md`.
3. **Map by responsibility, not by copying sections.** The method will explain that `proposal.md` distills why and what; delta specs state observable SHALL behavior and scenarios; `design.md` records how and actual alternatives; `tasks.md` orders work and names task-level verification. The issue is linked, not pasted wholesale.
4. **Keep acceptance traceable and evidence claims honest.** Load-bearing issue outcomes should be represented by spec scenarios when the change alters behavior, and tasks should verify the work against those scenarios. Do not invent a delta for docs/tooling-only work, claim an uncollected observation, or mistake a passing structural gate for product acceptance.
5. **Use human semantic review, not a new mechanical judgment gate.** The author checks problem/size, boundaries, requirement-to-scenario coverage, important failure or complementary cases, and task verification before handoff. Existing `openspec:check` remains responsible for its current structural rules.
6. **Record the durable process choice once.** Add a single `docs/decisions.md` index line linking to this design; keep the rationale here and do not copy it into the ledger.

## Alternatives

- **Add a Proposed note or intermediate proposal queue:** rejected because it would duplicate the existing issue/change handoff and require a new lifecycle with no current consumer.
- **Copy the neighboring repository's note flow or acceptance matrix:** rejected because its receivers and lifecycle differ; importing them would add ceremony and conflict with the BizSim schema.
- **Expand schema templates or add a semantic gate:** rejected because the gap is how authors prepare and review content, not missing artifact shapes. A mechanical gate cannot reliably judge completeness or business meaning and could encourage placeholder prose.
- **Require every technical decision before change creation:** rejected because it blocks useful proposals on non-contract implementation choices; those belong in design when they do not change the agreed behavior or acceptance.

## Risks / Trade-offs

- **The readiness guidance could become another exhaustive checklist.** Keep it as a compact set of decision rules and a short review list; the existing templates own field-level shape.
- **Acceptance may be mistaken for implementation evidence.** State that issue acceptance describes how completion can be judged; actual commands/results belong to tasks' verification and the Delivery Record after work runs.
- **Documentation-only planning has no product spec delta.** Keep `.openspec.yaml` `skip_specs: true`; do not create a governance requirement to satisfy validation.
- **A decision index entry could become duplicate rationale.** Keep it to one concise line linking to this design; this design remains the rationale owner.

## Migration Plan

No migration. Existing issue cards, OpenSpec changes, schemas, and archived artifacts remain valid; the revised method applies to future conversions.
