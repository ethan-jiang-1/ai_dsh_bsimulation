# Proposal: adopt-guard-contract

## Why

- `BUG-227`: `adoptionGuardsOpen` in `packages/bizsim-pack/src/lib/brief-core.mjs` read top-level `brief.recommendation`, whereas every valid `decision-brief/1` stores the recommendation under `brief.call.recommendation`. Real `conditional_go` briefs with unsatisfied `critical` conditions bypassed `bsim decide --type candidate_disposition --option adopt`.
- `BUG-228`: `appendDecision` in `packages/bizsim-pack/src/lib/ledger.mjs` swallowed `JSON.parse` errors on `assessment/DECISION.json` into `brief = null`, letting corrupt or `null` JSON bypass the adoption critical-guard check.
- Shared contract: H2 `candidate_disposition --option adopt` must read `brief.call.recommendation` from a valid JSON object `assessment/DECISION.json` and fail closed on any non-absent unreadable/corrupt/non-object brief.

## 可观察断言

- 入口: `bsim decide <runDir> --type candidate_disposition --option adopt --owner human`
- 看到: 对合法 `conditional_go`（`call.recommendation === 'conditional_go'` 且含未满足 `critical` 条件）或损坏/`null` 的 `assessment/DECISION.json`，命令退出 `2` 并报错拒绝，且 `state.json` 与 `decisions/DECISIONS.md` 保持不变。
- 反例: 若 `adoptionGuardsOpen` 退回读取 `brief.recommendation` 或 `ledger.mjs` 退回 `catch { brief = null; }`，对应回归测试必须立即变红。

## What Changes

- `packages/bizsim-pack/src/lib/brief-core.mjs`: `adoptionGuardsOpen` reads `brief?.call?.recommendation` (with JSDoc `DecisionBrief` structural type for `strictNullChecks`).
- `packages/bizsim-pack/src/lib/ledger.mjs`: `appendDecision` reads `assessment/DECISION.json` through `readJsonObject` and fails closed on any non-`absent` failure (`corrupt`, `escaped`, `unreadable`).
- `tests/lib/run/adoption-guard.e2e.mjs`: replace the synthetic top-level `brief.recommendation` fixture with schema-valid `validateBrief`-checked briefs and add per-symptom regressions for `BUG-227` and `BUG-228`.
- 明确不做：不改变 `assessment/DECISION.json` 缺失（`absent`）时的历史兼容放行与非 `adopt` 处置行为；不修改 `document-only.mjs` AST 规则（留待后续统一门禁棘轮）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run-gates`: enforce H2 adoption critical-guard inspection against `brief.call.recommendation` and fail closed when `assessment/DECISION.json` is corrupt, escaped, or non-object JSON.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/brief-core.mjs`, `packages/bizsim-pack/src/lib/ledger.mjs`, `tests/lib/run/adoption-guard.e2e.mjs`
- Compatibility: backward-compatible with valid `decision-brief/1` (`call.recommendation`) and absent-brief runs.
- Acceptance: `node --test tests/lib/run/adoption-guard.e2e.mjs`, `pnpm backlog:prove-red BUG-227-conditional-go-guard-wrong-field`, `pnpm backlog:prove-red BUG-228-adopt-swallows-corrupt-brief-guard`, `pnpm verify:fast`.

## Decomposition

- source_issue: `BUG-227-conditional-go-guard-wrong-field`
- change_count: 1
- this_change: none
- carried_issues: `BUG-228-adopt-swallows-corrupt-brief-guard`
- why_this_many: one contract family: H2 `candidate_disposition --option adopt` must enforce critical guards from a valid `decision-brief/1` object; 2 cards, 1 landing.
- not_split_because: `brief-core.mjs` (`adoptionGuardsOpen`) and `ledger.mjs` (`appendDecision` `adopt` brief read) execute the same adoption-guard gate sequentially.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/brief-core.mjs`, `packages/bizsim-pack/src/lib/ledger.mjs`
- seam: gate
- bounded question: Does H2 `adopt` read `brief.call.recommendation` and fail closed on corrupt/non-object `DECISION.json`?
- adjacent contracts: `validateBrief` (`decision-brief/1`), `readJsonObject` (`read.mjs`), `recordDecision` (`ledger.mjs`).
- evidence seam: `bsim decide` CLI (`tests/lib/run/adoption-guard.e2e.mjs`).
- not in scope: `document-only.mjs` AST catch-collapse rules; `DECISION.json` absence policy.
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/brief-core.mjs`, `packages/bizsim-pack/src/lib/ledger.mjs`
- discovery entry: `tests/lib/run/adoption-guard.e2e.mjs`
- earliest capture layer: `tests/lib/run/adoption-guard.e2e.mjs` (`e2e`)
