# Proposal: egress-plan-json-object

## Why

- `BUG-232`: `webEgressDecision` in `packages/bizsim-pack/src/hitl/egress.mjs` already used `readJsonObject` for `state.json` and `basis/sources.json`, but still read `research/plan.json` via raw `JSON.parse(caseFiles(runDir).read(...))` + `try/catch`. When `research/plan.json` contained `null`, `JSON.parse` returned `null` and `plan.status !== 'approved'` threw an uncaught `TypeError`.

## 可观察断言

- 入口: `webEgressDecision(runDir, 'web_fetch', { url })`
- 看到: 当 `research/plan.json` 为 `null`、`[]` 或损坏 JSON 时，返回 `{ kind: 'deny', reason }` 而不是抛 `TypeError`；合法 `approved` 计划的登记 URL 仍放行（`null`）。
- 反例: 若回退为 `JSON.parse(caseFiles(runDir).read(...))`，`cross-consumer-dirty-home.e2e.mjs` 对应回归用例变红。

## What Changes

- `packages/bizsim-pack/src/hitl/egress.mjs`: read `research/plan.json` via `readJsonObject(runDir, 'research/plan.json')` and deny (`{ kind: 'deny', reason }`) when `!planRes.ok`.
- `tests/cli/cross-consumer-dirty-home.e2e.mjs`: add `webEgressDecision denies null-JSON research/plan.json without throwing`.
- 明确不做：不改变 `shellEgressDecision` 及正常 `approved` URL 放行规则。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run-protocol`: require `webEgressDecision` to read `research/plan.json` via `readJsonObject` and deny non-object/corrupt plans without throwing.

## Impact

- Owner files: `packages/bizsim-pack/src/hitl/egress.mjs`, `tests/cli/cross-consumer-dirty-home.e2e.mjs`
- Compatibility: valid approved research plans and absent-plan denials unchanged.
- Acceptance: `node --test tests/cli/cross-consumer-dirty-home.e2e.mjs`, `pnpm backlog:prove-red BUG-232-egress-crashes-on-null-plan-json`.

## Decomposition

- source_issue: `BUG-232-egress-crashes-on-null-plan-json`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: solo bug fix on `hitl/egress.mjs` `research/plan.json` reading.
- not_split_because: `state.json` and `basis/sources.json` in `egress.mjs` already use `readJsonObject`; only `research/plan.json` remained.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/hitl/egress.mjs`
- seam: protocol
- bounded question: Does `webEgressDecision` deny `null`/`[]`/corrupt `research/plan.json` cleanly instead of throwing `TypeError`?
- adjacent contracts: `readJsonObject` (`read.mjs`).
- evidence seam: `tests/cli/cross-consumer-dirty-home.e2e.mjs`.
- not in scope: `commands/calc.mjs`/`research.mjs`/`case-export.mjs` (`BUG-236`).
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/hitl/egress.mjs`
- discovery entry: `tests/cli/cross-consumer-dirty-home.e2e.mjs`
- earliest capture layer: `tests/cli/cross-consumer-dirty-home.e2e.mjs` (`e2e`)
