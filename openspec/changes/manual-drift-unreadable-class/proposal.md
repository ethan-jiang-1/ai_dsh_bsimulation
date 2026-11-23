# Proposal: manual-drift-unreadable-class

## Why

- `BUG-242`: `packages/bizsim-pack/src/lib/manual.mjs#manualDrift` uses a local `runText` wrapper that catches every non-`GrammarError` exception (including `EACCES` and `EISDIR`) and returns `null`, causing unreadable manual files to be misreported as `missing` and causing unreadable `reference/PHASES.md` to skip all `reference/*` drift checks.

## 可观察断言

- 入口: `manualDrift(runDir)` / `describeManualDrift(runDir)`（`packages/bizsim-pack/src/lib/manual.mjs`，及调用方 `structure` gate / `bsim check`）
- 看到: 当 `AGENTS.md` 或 `reference/PHASES.md` 权限不可读（`EACCES`）或被替换为目录（`EISDIR`）时，归入 `unreadable` 而非 `missing`，且不会因 `reference/PHASES.md` 不可读而跳过 `reference/*` 检查；真实不存在（`ENOENT`）时仍归入 `missing`。
- 反例: 若回退为旧 `runText` 捕获回退逻辑，`tests/lib/run/run.spec.mjs` 对应回归用例变红。

## What Changes

- `packages/bizsim-pack/src/lib/manual.mjs`: replace `runText`'s swallow-all `try/catch` with `readTextResult` (`status === 'absent'` -> `missing`, otherwise `!ok` -> `unreadable`), extract `compareManualFile`, and gate the `reference/` scan on `readTextResult(runDir, 'reference/PHASES.md').status !== 'absent'`.
- `tests/lib/run/run.spec.mjs`: add `manualDrift classifies EACCES and EISDIR manual files as unreadable, not missing`.
- 明确不做：不改变缺失文件（`ENOENT`）入 `missing`、越界 symlink（G18）入 `unreadable`、或早于 `reference/` 的历史 run 跳过 `reference/*` 的语义。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run-gates`: classify unreadable/directory manual files (`EACCES`, `EISDIR`) as `unreadable` rather than `missing` in `manualDrift`.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/manual.mjs`, `tests/lib/run/run.spec.mjs`
- Compatibility: valid runs, genuinely missing files, and pre-reference runs behave identically.
- Acceptance: `node --test tests/lib/run/run.spec.mjs tests/lib/gates/artifact-gates.spec.mjs`, `pnpm backlog:prove-red BUG-242-manual-drift-reports-unreadable-as-missing`.

## Decomposition

- source_issue: `BUG-242-manual-drift-reports-unreadable-as-missing`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: solo bug fix in `manual.mjs`.
- not_split_because: one card, one module (`manual.mjs`).
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/manual.mjs`
- seam: gate
- bounded question: Does `manualDrift` report `EACCES` and `EISDIR` manual files in `unreadable` and avoid skipping `reference/*` when `reference/PHASES.md` is unreadable?
- adjacent contracts: `readTextResult` (`read.mjs`), `structure` gate (`gates/structure.mjs`).
- evidence seam: `tests/lib/run/run.spec.mjs`.
- not in scope: `no-silent-error-collapse` AST rule hardening (`Wave 4`).
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/manual.mjs`
- discovery entry: `tests/lib/run/run.spec.mjs`
- earliest capture layer: `tests/lib/run/run.spec.mjs` (`spec`)
