# Proposal: casecard-decisions-unreadable-copy

## Why

When a case bundle has valid `state.json` but an unreadable or malformed `decisions/DECISIONS.md` (returning `row.error: "decisions/DECISIONS.md: ..."`), `CaseCard` in `packages/bizsim-pack/src/client/surfaces/cases.mjs` unconditionally displays `cases.unreadableHint`, which blames `state.json` ("这个案件的 state.json 无法读取；修复后刷新再打开" / "This case state.json cannot be read; repair it and refresh").

## 可观察断言

- 入口: 在 `state.json` 合法但 `decisions/DECISIONS.md` 损坏（如替换为目录或非法表格）的情况下打开左栏「案件 (`Cases`)」
- 看到: 该案件卡片正文提示明确指出 `decisions/DECISIONS.md` 无法读取，不再误报 `state.json`；`state.json` 自身损坏时继续保留原提示
- 反例: 若 `CaseCard` 对以 `decisions/DECISIONS.md:` 开头的错误仍展示 `cases.unreadableHint`，新增回归测试 `tests/lib/cockpit/reachability.spec.mjs :: CaseCard distinguishes unreadable decisions/DECISIONS.md from state.json` 立即变红

## What Changes

- Add bilingual dictionary key `cases.unreadableDecisionsHint` to `packages/bizsim-pack/src/client/dictionaries-zh.mjs` and `dictionaries-en.mjs`.
- Branch `CaseCard` error hint selection in `packages/bizsim-pack/src/client/surfaces/cases.mjs` on `/^decisions\/DECISIONS\.md:/i.test(String(row.error))` to display `cases.unreadableDecisionsHint` while retaining `cases.unreadableHint` for `state.json` failures.
- Rebuild `packages/bizsim-pack/src/client/client.js`.
- Add regression test in `tests/lib/cockpit/reachability.spec.mjs`.
- 明确不做：不改变 `readCase` 后端错误格式，不改变 `state.json` 损坏分支文案。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: Distinguish unreadable `decisions/DECISIONS.md` case errors from unreadable `state.json` in `CaseCard` copy.

## Impact

- Owner files: `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/lib/cockpit/reachability.spec.mjs`
- Compatibility: `cases.unreadableHint` remains unchanged for `state.json` corruption.
- Acceptance: Regression test fails red then passes green (`BUG-308`).

## Decomposition

- source_issue: `BUG-308-casecard-blames-state-json-on-bad-decisions`
- change_count: 1
- this_change: casecard-decisions-unreadable-copy
- carried_issues: none
- why_this_many: Single UI error-attribution fix across `CaseCard` and dictionaries.
- not_split_because: Self-contained copy and branch in `CaseCard`.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/surfaces/cases.mjs`
- seam: ui
- bounded question: How should `CaseCard` attribute `decisions/DECISIONS.md` read failures without blaming `state.json`?
- adjacent contracts: `readCase` (`cockpit/cases.mjs`) and `cases.unreadableHint` in `cockpit-client.spec.mjs`
- evidence seam: `tests/lib/cockpit/reachability.spec.mjs`
- not in scope: `brief.unreadableHint` (`assessment/DECISION.json`)
- triggered policies: none

## Approval

- none: not a protected surface
- decision: approved

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/surfaces/cases.mjs`
- discovery entry: `Cases -> CaseCard`
- earliest capture layer: client
