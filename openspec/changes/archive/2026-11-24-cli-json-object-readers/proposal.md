# Proposal: cli-json-object-readers

## Why

- `BUG-236`: `commands/calc.mjs`, `lib/research.mjs`, and `lib/case-export.mjs` (`importCase`) parsed JSON via raw `JSON.parse` without `readJsonObject`/`parseJsonObject`. On valid JSON `null` (or arrays/scalars), all three crashed with uncaught `TypeError` (`Cannot read properties of null`) instead of explicit JSON-object contract diagnostics.

## 可观察断言

- 入口: `bsim calc`、`bsim research`、`importCase` (`bsim import`)
- 看到: 当 `scenarios/model.json`、`basis/basis.json`、`research/results.json`、`research/plan.json`、`basis/sources.json` 或导入归档 `state.json`/`manifest.json` 为 `null` 或非对象 JSON 时，明确报 `<file> must be a JSON object` 而非 `TypeError`。
- 反例: 若回退任一处的 `readJsonObject`/`parseJsonObject` 调用，`adversarial-matrix.e2e.mjs` 对应回归用例变红。

## What Changes

- `packages/bizsim-pack/scripts/bsim/commands/calc.mjs`: read `scenarios/model.json` and `basis/basis.json` via `readJsonObject`.
- `packages/bizsim-pack/src/lib/research.mjs`: read case JSON files in `readJson` via `readJsonObject`.
- `packages/bizsim-pack/src/lib/case-export.mjs`: parse archive `manifest.json` and `state.json` in `importCase` via `parseJsonObject`.
- `tests/cli/adversarial-matrix.e2e.mjs`: add `calc, research, and import fail with explicit object-JSON errors on null JSON instead of TypeError`.
- 明确不做：不改变合法 JSON 对象的读取与计算语义，以及缺失文件原有的报错路径。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run-protocol`: require `bsim calc`, `research.mjs`, and `importCase` to validate object-JSON inputs via `readJsonObject` / `parseJsonObject`.

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/commands/calc.mjs`, `packages/bizsim-pack/src/lib/research.mjs`, `packages/bizsim-pack/src/lib/case-export.mjs`, `tests/cli/adversarial-matrix.e2e.mjs`
- Compatibility: valid JSON object inputs behave identically.
- Acceptance: `node --test tests/cli/adversarial-matrix.e2e.mjs tests/cli/calc.e2e.mjs tests/cli/export.e2e.mjs`, `pnpm backlog:prove-red BUG-236-cli-json-readers-crash-on-null`.

## Decomposition

- source_issue: `BUG-236-cli-json-readers-crash-on-null`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: solo bug fix covering the three CLI/import object-JSON readers named in `BUG-236`.
- not_split_because: one card, one `readJsonObject`/`parseJsonObject` contract.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/scripts/bsim/commands/calc.mjs`, `packages/bizsim-pack/src/lib/research.mjs`, `packages/bizsim-pack/src/lib/case-export.mjs`
- seam: protocol
- bounded question: Do `calc`, `research`, and `importCase` fail with explicit JSON-object diagnostics instead of `TypeError` on `null` JSON?
- adjacent contracts: `readJsonObject`, `parseJsonObject` (`read.mjs`).
- evidence seam: `tests/cli/adversarial-matrix.e2e.mjs`.
- not in scope: `egress.mjs` (`BUG-232`), `digest.mjs` (`BUG-237`).
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/read.mjs` (callers in `calc.mjs`, `research.mjs`, `case-export.mjs`)
- discovery entry: `tests/cli/adversarial-matrix.e2e.mjs`
- earliest capture layer: `tests/cli/adversarial-matrix.e2e.mjs` (`e2e`)
