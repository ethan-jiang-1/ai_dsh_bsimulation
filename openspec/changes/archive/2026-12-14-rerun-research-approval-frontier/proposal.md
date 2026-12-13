# Proposal: rerun-research-approval-frontier

## Why

`bsim rerun` rotates `decisions/DECISIONS.md` into `history/iter-N/` and carries only the confirmed `frame_run` row forward (BUG-737's scope). A confirmed `research_approve` row is a whole-case fact too, and `research/plan.json` is not rotated, so after a rerun the plan says `approved` while the live ledger holds no approval: `src/lib/research.ts` then refuses web access (`BIZSIM_WEB_PLAN_UNRECORDED`) and `bsim research approve` refuses a non-`draft` plan, so the operator cannot recover in place (BUG-749, found by the BUG-737 review).

## 可观察断言

- 入口: approve a research plan at basis, then `bsim rerun`.
- 看到: the live ledger and `research/plan.json` agree — both approved (the row is carried) — so `researchApprovalOf` still passes and web egress stays allowed.
- 反例: carrying only `frame_run` leaves `ledger=false, plan=true`, the exact `AssertionError: plan and ledger must agree after rerun` the regression reports.

## What Changes

- `rerun.ts` carries the confirmed whole-case rows (`frame_run` and `research_approve`) into the new iteration's ledger, one type at a time, through the same contained writer.
- 明确不做: no plan reset, no change to `researchApprovalOf` or the approval CLI's phase rules.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`, `packages/bizsim-pack/src/lib/ledger.ts`, `tests/cli/commands.spec.ts`
- Compatibility: a case without an approval row rotates exactly as before; the frame row's carry is unchanged.
- Acceptance: `tests/cli/commands.spec.ts :: bsim rerun keeps a confirmed research_approve row ...`, `pnpm backlog:prove-red BUG-749`.

## Decomposition

- source_issue: `BUG-749-rerun-rotates-research-approval-frontier`
- change_count: 1
- this_change: `rerun-research-approval-frontier`
- carried_issues: none
- why_this_many: one rotation rule in one owner.
- not_split_because: nothing else shares the rule.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`
- seam: protocol
- bounded question: does a whole-case decision survive an iteration rotation?
- adjacent contracts: `run/lifecycle` rerun, `run/protocol` research approval
- evidence seam: the real `rerun` handler over a real approved plan
- not in scope: the plan file's content, the approval phase rules, web egress itself
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`
- discovery entry: `bsim rerun`
- earliest capture layer: CLI handler (`tests/cli/commands.spec.ts`)
