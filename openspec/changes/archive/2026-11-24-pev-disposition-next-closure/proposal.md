# Proposal: pev-disposition-next-closure

## Why

- `BUG-252`: `checkDispositions` in `packages/bizsim-pack/src/lib/gates/pev.mjs` returned early when `DISPOSITION.md` carried no disposition table, so the `## Next` rule (and the non-pass `repair|escalate|block|human_review` requirement) never ran. A failed lane with an empty `Findings` table and a placeholder `DISPOSITION.md` therefore reported only the verdict mismatch, not the missing next step.
- Shared contract: `## Next` is required for every PEV iteration, independent of whether findings exist; a non-pass verdict must name a repair/escalate/block/human_review route.

## 可观察断言

- 入口: `bsim check <run> --gate pev`
- 看到: 当 `pev/<lane>/iter-<n>/DISPOSITION.md` 没有处置表、`VALIDATE.md` 也没有 `F-*` 发现项时，门禁仍报 `DISPOSITION.md has no ## Next`（非 pass 时还要求命名 repair/escalate/block/human_review）；有处置表时的既有行校验不变。
- 反例: 若把 `## Next` 校验放回早退分支之后，`tests/lib/gates/artifact-gates.spec.mjs` 的对应回归立即变红。

## What Changes

- `packages/bizsim-pack/src/lib/gates/pev.mjs`: split the row rules into `checkDispositionRows`; run the `## Next` rule unconditionally in `checkDispositions`.
- `tests/lib/gates/artifact-gates.spec.mjs`: one permanent regression.
- 明确不做：不改 `DISPOSITIONS` 的 accept/reject/defer 枚举、不改 `validation_verdict` 与 hook 规则。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run-gates`: a PEV iteration requires `## Next` whether or not a disposition table exists.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/gates/pev.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`
- Compatibility: a document with a legal disposition table and `## Next` keeps its verdict; only the absent-table path changes.
- Acceptance: `node --test tests/lib/gates/artifact-gates.spec.mjs tests/lib/gates/pev-contract.e2e.mjs`, `backlog:prove-red BUG-252…`, `verify:fast`.

## Decomposition

- source_issue: `BUG-252-pev-disposition-skips-next-when-table-absent`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one card, one contract: the `## Next` requirement is unconditional.
- not_split_because: the missing table and the missing `## Next` are one gate function's two rules.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/gates/pev.mjs`
- seam: gate
- bounded question: Does the PEV gate require `## Next` when no disposition table exists, while a legal document keeps its verdict?
- adjacent contracts: `checkDispositionRows`, `DISPOSITIONS`, `validation_verdict` rules.
- evidence seam: `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/gates/pev-contract.e2e.mjs`
- not in scope: disposition enums, hook results, verdict parsing.
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/gates/pev.mjs`
- discovery entry: `tests/lib/gates/artifact-gates.spec.mjs`
- earliest capture layer: `tests/lib/gates/artifact-gates.spec.mjs` (`spec`)
