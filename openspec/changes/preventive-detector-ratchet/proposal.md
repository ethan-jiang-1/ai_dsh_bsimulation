# Proposal: preventive-detector-ratchet

## Why

- Post-fix analysis of `BUG-227..BUG-247` identified three recurring detector blind spots in `checks/gates/`: `no-silent-error-collapse` misses empty `new Map()`/`new Set()` returns, unguarded variable-default fallback assignments in `catch`, and tail `return <sentinel>` fallthroughs after a partial `if (error ...)` branch; `no-unchecked-json-deref` misses multi-statement `const data = JSON.parse(...); data.prop` dereferences; and `STRICT_FILES` excludes both newly fixed core domain modules and client surfaces (blocked by untyped `React = null` in `src/client/react.mjs`). Several live gate siblings (`gates/assessment.mjs`, `gates/sources.mjs`) still carry the same patterns, and `checks/mutants/run.mjs` lacks mutants guarding the fixed invariants.

## 可观察断言

- 入口: `node checks/gates/document-only.mjs`、`node checks/verify/typecheck.mjs`、`pnpm test:mutants`、`node --test tests/checks/gates/document-only.test.mjs tests/checks/gates/static-shapes.test.mjs`
- 看到: 收紧后的 AST linter 与 `strictNullChecks` 在正反测试中准确阻断尾跌落 `return null`、`catch { return new Map(); }`、`catch { x = 1; }`、多句未校验 `JSON.parse` 解引用与 client `SettingsTab`/`ProcessTab`/`actions` 可空解引用；活代码（含 `gates/assessment.mjs`、`gates/sources.mjs`）零违规且新增 mutants 全部 `KILLED`。
- 反例: 若回退任一 linter 检查、`STRICT_FILES` 条目或 mutant，`tests/checks/gates/{document-only,static-shapes}.test.mjs` 或 `pnpm test:mutants` 变红。

## What Changes

- `checks/gates/document-only.mjs`: harden `no-silent-error-collapse` (flag empty `new Map()`/`new Set()`, unguarded catch-block fallback assignments to constants/identifiers, and unguarded tail sentinel returns/throws omission in catch blocks that only branch on one error subset) and `no-unchecked-json-deref` (flag multi-statement `const/let x = JSON.parse(...)` dereferences before an object-type check in the same scope).
- `checks/gates/static-shapes.mjs` & `packages/bizsim-pack/src/client/react.mjs`: annotate `React` binding as `/** @type {any} */ (null)` to clear false positives and expand `STRICT_FILES` to cover `BUG-227..BUG-247` domain and client modules.
- `packages/bizsim-pack/src/lib/gates/assessment.mjs` & `packages/bizsim-pack/src/lib/gates/sources.mjs` (plus any other newly flagged live sites): migrate raw/silent fallbacks to fail-closed `readJsonObject` / `parseJsonObject`.
- `checks/mutants/run.mjs` & `tests/checks/gates/{document-only,static-shapes}.test.mjs`: add AST/shape unit regressions and mutants `M37+` guarding the hardened invariants.
- 明确不做：不新增第 22 个仓库门禁、不引入第三方 AST linter、不破坏 DSH Home 域 `setup`/`env` 既定合法读取模式。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run-gates`: ratchet `document-only` AST error-collapse / JSON-deref rules, `static-shapes` `STRICT_FILES` coverage, live gate readers, and mutation kill baseline.

## Impact

- Owner files: `checks/gates/document-only.mjs`, `checks/gates/static-shapes.mjs`, `checks/mutants/run.mjs`, `packages/bizsim-pack/src/client/react.mjs`, `packages/bizsim-pack/src/lib/gates/assessment.mjs`, `packages/bizsim-pack/src/lib/gates/sources.mjs`, `tests/checks/gates/document-only.test.mjs`, `tests/checks/gates/static-shapes.test.mjs`
- Compatibility: valid run artifacts and DSH-home helpers are unaffected; corrupt/non-object gate ledgers now fail explicitly instead of silently collapsing to empty maps/sets.
- Acceptance: `node --test tests/checks/gates/*.test.mjs tests/lib/gates/*.spec.mjs`, `pnpm test:mutants`, `pnpm verify`.

## Decomposition

- source_issue: `2026-11-24-preventive-detector-ratchet`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: single cohesive detector-ratchet change linking AST rules, live cleanups, `STRICT_FILES`, and mutant guards.
- not_split_because: tightened repo gates immediately check the live tree, so rule updates and live sibling cleanups must land together.
- landing_order: 1/1

## Change Focus

- primary owner: `checks/gates/document-only.mjs`, `checks/gates/static-shapes.mjs`, `checks/mutants/run.mjs`
- seam: gate
- bounded question: Do the ratcheted AST checks, expanded `STRICT_FILES`, and new mutants catch the `BUG-227..BUG-247` defect classes with zero false positives across the live repo?
- adjacent contracts: `readJsonObject` / `parseJsonObject` (`read.mjs`), `verify.mjs`, `gates/{assessment,sources}.mjs`.
- evidence seam: `tests/checks/gates/document-only.test.mjs`, `tests/checks/gates/static-shapes.test.mjs`, `checks/mutants/run.mjs`.
- not in scope: migrating `.mjs` files to `.ts` (`ISSUE-2026-11-23-result-types-strict-null-and-reachability`).
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/gates/document-only.mjs`, `checks/gates/static-shapes.mjs`
- discovery entry: `tests/checks/gates/document-only.test.mjs`, `tests/checks/gates/static-shapes.test.mjs`, `checks/mutants/run.mjs`
- earliest capture layer: `tests/checks/gates/document-only.test.mjs` (`unit`)
