# Proposal: cases-runs-eacces-refusal

## Why

- `BUG-230`: `readWorkspace` in `packages/bizsim-pack/src/cockpit/cases.mjs` wrapped `readRunSetEntries(runsDir)` in a bare `catch { return { path: dir, isWorkspace: false, runs: [] }; }`, silently collapsing `EACCES` on an unreadable `runs/` directory into an empty non-workspace response while `bsim list` failed with `EACCES`.

## 可观察断言

- 入口: `readCases([ws])` 与 `POST /bizsim/cases`
- 看到: 当工作区的 `runs/` 目录存在但不可读（如 `chmod 000` 触发 `EACCES`）时，`readCases` 显式抛错、`/bizsim/cases` 返回 `400`，与 `bsim list` 一致拒绝而非返回 `isWorkspace: false, runs: []`。
- 反例: 若恢复 `readWorkspace` 中的无差别 `catch`，`cross-consumer-dirty-home.e2e.mjs` 对应回归用例变红。

## What Changes

- `packages/bizsim-pack/src/cockpit/cases.mjs`: remove the blanket `try/catch` around `readRunSetEntries(runsDir)` in `readWorkspace` so non-missing errors (`EACCES`, `ENOTDIR`, etc.) propagate to `readCases` and `casesRoute` (`400`).
- `tests/cli/cross-consumer-dirty-home.e2e.mjs`: add `unreadable runs directory (EACCES) fails closed across bsim list, readCases, and /bizsim/cases`.
- 明确不做：不改变 `runs/` 缺失（返回 `isWorkspace: false, runs: []`）和单案例 `state.json` 损坏行级 `row.error` 降级行为。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: require `readCases` and `POST /bizsim/cases` to fail closed on unreadable `runs/` directories (`EACCES`) matching `bsim list`.

## Impact

- Owner files: `packages/bizsim-pack/src/cockpit/cases.mjs`, `tests/cli/cross-consumer-dirty-home.e2e.mjs`
- Compatibility: missing `runs/` (`readRunSetEntries` returns `[]`) and row-level corrupt bundles unchanged.
- Acceptance: `node --test tests/cli/cross-consumer-dirty-home.e2e.mjs tests/lib/cockpit/cockpit-cases.e2e.mjs`, `pnpm backlog:prove-red BUG-230-cases-swallows-eacces-on-runs`.

## Decomposition

- source_issue: `BUG-230-cases-swallows-eacces-on-runs`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: solo bug fix on `cockpit/cases.mjs` `EACCES` propagation.
- not_split_because: `readRunSetEntries` and `casesRoute` already handle missing `runs/` and thrown errors correctly; only `readWorkspace` swallowed the error.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/cases.mjs`
- seam: protocol
- bounded question: Does `readCases` / `/bizsim/cases` refuse unreadable `runs/` (`EACCES`) consistently with `bsim list`?
- adjacent contracts: `readRunSetEntries` (`workspace.mjs`), `casesRoute` (`cockpit/routes.mjs`).
- evidence seam: `tests/cli/cross-consumer-dirty-home.e2e.mjs`.
- not in scope: `manualDrift` (`BUG-242`), `document-only.mjs` AST rules.
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/cockpit/cases.mjs`
- discovery entry: `tests/cli/cross-consumer-dirty-home.e2e.mjs`
- earliest capture layer: `tests/cli/cross-consumer-dirty-home.e2e.mjs` (`e2e`)
