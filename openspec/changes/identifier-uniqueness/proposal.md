# Proposal: identifier-uniqueness

## Why

- `BUG-260`: a PEV lane could hold `iter-1` and `iter-01`; the gate sorted by number and picked one by list order, so a failing sibling round stayed invisible, and `pevAttempts` counted the duplicate as an extra retry.
- `BUG-265`: `decisionRows` never checked for a repeated `DEC-*`, and `nextDecisionId` derived the next id from the file alone — deleting the newest row recycled its number.
- Shared contract: a numeric identity names exactly one artifact, and an issued id is never reused.

## 可观察断言

- 入口: `bsim check <run> --gate pev` 与 `bsim decide …` / `bsim check <run> --gate final`
- 看到: 同一 lane 出现 `iter-01` 与 `iter-1` 时报 `… are the same iteration`；`decisions/DECISIONS.md` 出现重复 `DEC-*` 时读者抛 `G8` 具名错误；删除最新一行后再次 `decide` 得到 `DEC-002` 而不是回收 `DEC-001`。
- 反例: 回退 lane 去重、重复检查或 `active_decision` 参与取号，对应回归立即变红。

## What Changes

- `packages/bizsim-pack/src/lib/gates/pev.mjs`: 每个 lane 的迭代数字唯一，重复即具名报错。
- `packages/bizsim-pack/src/lib/decisions.mjs`: `decisionRows` 对重复 id 抛 `G8`；`pevAttempts` 按数字去重。
- `packages/bizsim-pack/src/lib/ledger.mjs`: `nextDecisionId` 同时考虑 `state.active_decision`，已发的号不回收。
- `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/run/run.spec.mjs`: 每卡一个永久回归。
- 明确不做：不改重试上限、不改决策表 schema、不改 legacy 案例语义。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run-gates`: a numeric iteration names one lane directory.
- `run-protocol`: a decision id is issued once and never reused.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/gates/pev.mjs`, `packages/bizsim-pack/src/lib/decisions.mjs`, `packages/bizsim-pack/src/lib/ledger.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/run/run.spec.mjs`
- Compatibility: unambiguous lanes and a monotonic ledger keep their behavior.
- Acceptance: the gate/run suites, `backlog:prove-red` for both cards, `verify:fast`.

## Decomposition

- source_issue: `BUG-260-pev-duplicate-iteration-hides-fail`
- change_count: 1
- this_change: none
- carried_issues: `BUG-265-decisions-duplicate-id-and-reuse`
- why_this_many: one family: a numeric id names exactly one artifact and is never reused; 2 cards.
- not_split_because: both are "identity is derived by max/sort without a uniqueness check", in two id spaces fixed together.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/gates/pev.mjs`, `packages/bizsim-pack/src/lib/decisions.mjs`, `packages/bizsim-pack/src/lib/ledger.mjs`
- seam: state
- bounded question: Does every numeric identity reject a duplicate and never recycle an issued value?
- adjacent contracts: `iterationNumber`, `registerRows`, `active_decision`.
- evidence seam: `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/run/run.spec.mjs`
- not in scope: the retry cap value, the decision schema.
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/decisions.mjs`
- discovery entry: `tests/lib/run/run.spec.mjs`
- earliest capture layer: `tests/lib/run/run.spec.mjs` (`spec`)
