# Proposal: issue-to-openspec-readiness

## Why

The issue-to-OpenSpec bridge checks whether an issue has an outcome, scope, acceptance means, and an owner, but it does not explain how those inputs should become the distinct BizSim OpenSpec artifacts. This leaves requirement confirmation, acceptance intent, technical decisions, and implementation verification to be reconstructed inconsistently at change creation time; issue 2026-10-29-issue-to-openspec-readiness records the gap.

## What Changes

- Add a compact readiness guide to the existing bridge method: distinguish confirmed facts, assumptions, and unresolved judgments; require an observable outcome, scope/non-scope, acceptance means, and a resolved owner/change boundary before creating a change.
- Map issue intent to the BizSim proposal, delta spec scenarios, design decisions, and verifiable tasks without copying the issue wholesale or treating implementation details as behavior requirements.
- Define where unresolved items go and add a human semantic review checklist for traceability, boundary/failure cases, and acceptance coverage.
- Borrow only the neighboring repository's preparation principles; retain BizSim's issue, OpenSpec, approval, and change-cardinality workflows.
- 明确不做：不新增 Proposed note、issue 状态、队列、审批或 artifact；不改 OpenSpec schema/templates、specs、gates、工具或产品行为；不复制相邻仓的 note 生命周期和具体路由流程。

## Capabilities

### New Capabilities

- none: this is a repository method/documentation change with no product behavior contract; `.openspec.yaml` sets `skip_specs: true`.

### Modified Capabilities

- none: no requirement-level behavior changes; `openspec/specs/` remains unchanged.

## Impact

- Owner files: `_backlog/methods/issues-to-openspec.md`; one durable-decision index row in `docs/decisions.md` pointing to this change's design.
- Compatibility: no runtime, package, capability, OpenSpec schema, template, or gate contract changes; existing issues and changes remain valid.
- Acceptance: the method states readiness inputs, artifact mapping, unresolved-item handling, and semantic review; the decision ledger has one resolvable line; `pnpm verify`, `pnpm test`, and `pnpm openspec:check` pass after application.

## Decomposition

- source_issue: `2026-10-29-issue-to-openspec-readiness`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one existing bridge method owns the complete issue-to-artifacts preparation guidance.
- not_split_because: readiness, mapping, unresolved handling, and review form one conversion procedure and have no independent contract or landing boundary.
- landing_order: issue-to-openspec-readiness

## Change Focus

- primary owner: `_backlog/methods/issues-to-openspec.md`
- seam: skill
- bounded question: what must a clarified issue contain, and how should that intent be carried into BizSim OpenSpec artifacts without adding another workflow layer?
- adjacent contracts: `_backlog/issues/README.md` owns issue shape; `openspec/schemas/bizsim/schema.yaml` and `templates/` own artifact instructions and shapes; this change does not edit them.
- evidence seam: review the method against the source issue and BizSim schema, then run `pnpm verify`, `pnpm test`, and `pnpm openspec:check` during apply.
- not in scope: backlog schema/state changes, OpenSpec schema/template/gate changes, product requirements, implementation, or adoption of another repository's Proposed note lifecycle. In scope: one decision-ledger index line pointing to this design, as required by repo policy.
- triggered policies: `openspec/policies/simple-reliable-control.md` (avoid a new carrier or mechanical judgment gate).

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `_backlog/methods/issues-to-openspec.md`; `docs/decisions.md` is only the index pointer
- discovery entry: `_backlog/methods/README.md` → issue-to-openspec bridge method
- earliest capture layer: clarified issue review, before `pnpm openspec:new` creates a change
