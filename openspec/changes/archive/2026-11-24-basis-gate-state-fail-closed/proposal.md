# Proposal: basis-gate-state-fail-closed

## Why

- `BUG-233`: `runVersion` in `packages/bizsim-pack/src/lib/gates/basis.mjs` wrapped `readState(runDir)` in `try { ... } catch { return 0; }`, swallowing `SyntaxError` and `GrammarError` (`G18` symlink escape) as legacy version `0`. When `basis/BASIS.md` and `basis/basis.json` were present (even lacking `frame_ref`), `checkBasis` returned `ok: true` with `errors: []`.

## 可观察断言

- 入口: `bsim check <runDir> --gate basis` / `runGate(runDir, 'basis')`
- 看到: 当 `state.json` 损坏或为越界符号链接时，即使 `basis/BASIS.md` 与 `basis/basis.json` 存在，`checkBasis` / `runGate(runDir, 'basis')` 仍返回 `ok: false` 并在 `errors` 中报告 `state:` 错误。
- 反例: 若恢复 `runVersion` 的 `catch { return 0; }`，`adversarial-matrix.spec.mjs` 对应回归用例变红。

## What Changes

- `packages/bizsim-pack/src/lib/gates/basis.mjs`: replace `runVersion`'s silent `catch { return 0; }` with `readRunState(runDir)` (`./read-state.mjs`), pushing `stateRead.error` into `errors` so corrupt, missing, or escaped `state.json` always fails `checkBasis`.
- `tests/lib/gates/adversarial-matrix.spec.mjs`: add `checkBasis fails closed when state.json is corrupt or symlink-escaped even with valid BASIS artifacts`.
- 明确不做：不改变合法无 `run_schema_version` 的 v0 legacy `state.json`（仍跳过 `frame_ref` 检查）与正常 v11 门禁行为。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run-gates`: require `checkBasis` to report `readRunState` failures (corrupt, missing, or escaped `state.json`) rather than falling back to legacy version `0`.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/gates/basis.mjs`, `tests/lib/gates/adversarial-matrix.spec.mjs`
- Compatibility: valid v0 legacy runs (`state.json` present without `run_schema_version`) remain green.
- Acceptance: `node --test tests/lib/gates/adversarial-matrix.spec.mjs`, `pnpm backlog:prove-red BUG-233-basis-gate-swallows-corrupt-state`.

## Decomposition

- source_issue: `BUG-233-basis-gate-swallows-corrupt-state`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: solo bug fix on `gates/basis.mjs` `state.json` failure handling.
- not_split_because: all sibling gates (`sources`, `structure`, `scenario`, `assessment`, `brief`, `final`) already use `readRunState` or record `readState` failures.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/gates/basis.mjs`
- seam: gate
- bounded question: Does `checkBasis` fail closed when `state.json` is corrupt or symlink-escaped even when valid `BASIS.md`/`basis.json` exist?
- adjacent contracts: `readRunState` (`gates/read-state.mjs`), `runGate` (`check.mjs`).
- evidence seam: `tests/lib/gates/adversarial-matrix.spec.mjs`.
- not in scope: `document-only.mjs` AST rules (`no-silent-error-collapse`).
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/gates/basis.mjs`
- discovery entry: `tests/lib/gates/adversarial-matrix.spec.mjs`
- earliest capture layer: `tests/lib/gates/adversarial-matrix.spec.mjs` (`spec`)
