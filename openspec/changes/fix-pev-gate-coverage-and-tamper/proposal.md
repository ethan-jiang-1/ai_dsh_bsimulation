# Proposal: fix-pev-gate-coverage-and-tamper

## Why

`checkPev` in `packages/bizsim-pack/src/lib/gates/pev.mjs` had two PEV verification gaps: (1) an empty `candidates/<id>/pev/c/` directory (containing no `iter-*`) was still added to `inspectedMembers` before `iters.length === 0` skipped the loop, bypassing comparison-set completeness checks (BUG-510); and (2) `mutatingValidateToolCall` missed `str_replace_editor` mutations and `pwsh` shell writes targeting `VALIDATE.md` (and failed to read `data.tool` / `data.args` event payloads) (BUG-518).

## 可观察断言

- 入口: `bsim check <run> --gate pev` / `checkPev(runDir)`（`packages/bizsim-pack/src/lib/gates/pev.mjs`）
- 看到: 当已确认多候选对照集下某成员仅存在空 `candidates/<id>/pev/c/`（或无合法 `iter-*`）时，`checkPev` 明确报错缺少当前轮 PEV-C 验证；当 Lead 会话使用 `str_replace_editor`（非 `view`）或 `pwsh` 修改 `VALIDATE.md` 时，`checkPev` 明确报告 Lead 篡改错误。
- 反例: 若将 `inspectedMembers.add` 移回循环跳过前，或移除 `str_replace_editor`/`pwsh` 检出，`tests/lib/gates/comparison-round.e2e.mjs` 与 `tests/lib/gates/pev-contract.e2e.mjs` 立即转红。

## What Changes

- Record `inspectedMembers.add(lane.candidate)` only after `valid.length > 0` in `checkPev` (`packages/bizsim-pack/src/lib/gates/pev.mjs`).
- Share `HOST_WRITE_TOOLS` and `HOST_SHELL_TOOLS` from `packages/bizsim-pack/src/host/trace-log.mjs` into `gates/pev.mjs`, extend `SHELL_MUTATE` with PowerShell write cmdlets, handle `str_replace_editor` (non-`view`), and read `data.tool` / `data.args` alongside `data.message`.
- 明确不做：不改变单一候选已设 `active_candidate` 与 `comparison_round = 0` 路径行为；不误报只读 `str_replace_editor(command='view')`；不放宽或跳过 `structure` 门禁。

## Capabilities

### New Capabilities

- none: existing capability `run/gates` (`PEV gate`) owns comparison-set PEV completeness and Lead anti-tamper checks.

### Modified Capabilities

- none: skip-specs bug-fix hardening `checkPev` (`x-conforms-to: run/gates::PEV gate enforces disposition, validator identity, attempt cap, and anti-tamper`).

## Impact

- Owner files: `packages/bizsim-pack/src/lib/gates/pev.mjs`, `packages/bizsim-pack/src/host/trace-log.mjs`
- Compatibility: backward-compatible for valid PEV-A / PEV-C lanes and read-only inspection calls.
- Acceptance: `tests/lib/gates/comparison-round.e2e.mjs`, `tests/lib/gates/pev-contract.e2e.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/gates/gates.spec.mjs`, `tests/contracts/defensive-coverage.spec.mjs`, `pnpm verify:fast`, and `pnpm backlog:prove-red` x2.

## Decomposition

- source_issue: `BUG-510-pev-gate-empty-pevc-dir-bypasses-comparison-set-check`
- change_count: 1
- this_change: fix-pev-gate-coverage-and-tamper
- carried_issues: `BUG-518-pev-tamper-check-misses-str-replace-editor-and-pwsh`
- why_this_many: Both enforce the `run/gates` PEV integrity invariant in `packages/bizsim-pack/src/lib/gates/pev.mjs`.
- not_split_because: Both are owned by `checkPev` in `gates/pev.mjs` and jointly enforce that every confirmed comparison candidate has untampered validator-verified PEV evidence.
- landing_order: 1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/gates/pev.mjs`
- seam: gate
- bounded question: Does `checkPev` require at least one valid `iter-*` for every confirmed comparison member and detect Lead tampering across DSH `str_replace_editor` and `pwsh` tools?
- adjacent contracts: `HOST_WRITE_TOOLS`, `HOST_SHELL_TOOLS` (`packages/bizsim-pack/src/host/trace-log.mjs`)
- evidence seam: `tests/lib/gates/comparison-round.e2e.mjs`, `tests/lib/gates/pev-contract.e2e.mjs`
- not in scope: Markdown table / grammar parsing (`document.mjs`), `structure.mjs`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/run/gates/spec.md`
- discovery entry: `packages/bizsim-pack/src/lib/gates/pev.mjs` (`checkPev`, `mutatingValidateToolCall`)
- earliest capture layer: `tests/lib/gates/comparison-round.e2e.mjs`, `tests/lib/gates/pev-contract.e2e.mjs`
