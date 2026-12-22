# Proposal: round6-shell-and-host-fences

## Why

Round 6 found 16 live P0/P1 defects in shell parsing, host egress/role guards, session/workspace fencing, retry-breaker canonicalization, transaction appends, and PEV tamper detection (`BUG-968`, `BUG-981..995`). An additional card (`BUG-996`) was investigated and closed `不修` because `tests/lib/gates/artifact-gates.spec.ts:924` explicitly requires `appendContained` to refuse symlinked leaves via `O_NOFOLLOW` even when `{ rejectSymlinks: false }`.

## 可观察断言

- 入口: `answersWriteDecision` / `evaluateHostToolGuard` / `installHostToolGuards` / `shellWriteTargetsFrom` / `runGate(runDir, 'pev')` / `enterSession` / `readRetryBreakerSnapshot` / `writeTransaction`
- 看到: 全部 16 条绕过/隔离失效/状态损坏路径均被确定性拦截或正确保持一致，既有合法读命令、`cp -t work`、`python3 -m json.tool`/`http.server` 与 `eval "cat state.json"` 继续放行
- 反例: 任一修复被反向回退后，对应的 `.spec.ts` / `.e2e.ts` 回归测试立刻变红

## What Changes

- `src/lib/gates/pev.ts` (`BUG-968`): collect all `validate.md` targets inside `for` loops where the body redirects or invokes a write verb with `$var`, eliminating decoy-first masking and non-redirect bypasses.
- `src/lib/shell.ts` (`BUG-982`, `BUG-983`, `BUG-984`, `BUG-986`, `BUG-988`, `BUG-989`): add `targetDirectoriesOf` / `sedWriteTargets`, `--` handling for `xxd`, bundled `-ce` / `eval` / shell heredoc body scanning, `subshell cd` / `pushd` / `popd` / `cd -` cwd tracking, attached inline interpreter flags (`php -r`, `deno eval`), and array-subscript command substitution detection.
- `src/hitl/egress.ts` (`BUG-981`, `BUG-984`, `BUG-985`, `BUG-986`, `BUG-989`, `BUG-990`): fail closed on dynamic indirect `eval` / `sh -c` / `command eval` / `builtin eval`, check all repeated output targets, allowlist read-only `python3 -m` modules (`json.tool`, `pydoc`, `http.server`), catch attached `-e`/`-E` / `php -r` / `deno eval` (including `File.write`/`IO.write`/`file_put_contents`/`Deno.write*`), honor `xxd --`, and deny `tar --checkpoint-action`/`--use-compress-program`/`-I`, `sort --compress-program`, `git --ext-diff`, and dangerous env exec hooks (`GIT_EXTERNAL_DIFF`, `GIT_PAGER`, `PAGER`, `LESSOPEN`, `LESSCLOSE`, `EDITOR`, `VISUAL`).
- `src/hitl/role-guard.ts` (`BUG-987`, `BUG-993`): match any candidate PEV lane name in `VALIDATOR_ENCLOSING_DIRS_RE` (`pev/[^/]+`), and release uncommitted panelist verdict reservations on `tools/result` `isError: true` when the file does not exist on disk.
- `src/host/workspace.ts` (`BUG-991`, `BUG-992`): key in-memory view/reset fallback sets by `${stateDir}\0${sessionId}` and restore prior reset mark if `workingDirectory.set` throws.
- `src/lib/write.ts` (`BUG-994`): track `pendingAppend` per canonical target inside `writeTransaction` so duplicate `append: true` entries preserve all bytes.
- `src/host/retry-breaker.ts` (`BUG-995`): canonicalize `runDir` and `active.stateRunDir` before comparing active breaker snapshots.
- 明确不做：不放宽 `appendContained` 的 `O_NOFOLLOW` 叶子拒绝（`BUG-996` 已按既有安全不变量关闭 `不修`）；不扩展为开放式 Bash 模拟器（遵循 `R-060`）；不改动 `vendor/dsh/`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/gates/pev.ts`, `packages/bizsim-pack/src/lib/shell.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/hitl/role-guard.ts`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/lib/write.ts`, `packages/bizsim-pack/src/host/retry-breaker.ts`
- Compatibility: strictly tighter fail-closed fences and consistent state restoration; zero schema/CLI breaking changes.
- Acceptance: 10 targeted Vitest suites (`188/188`) + `pnpm openspec:check` + per-card `pnpm backlog:prove-red` + independent subagent review.

## Decomposition

- source_issue: `BUG-981-indirect-eval-sh-c-wrapper-bypass`
- change_count: 1
- this_change: none
- carried_issues: `BUG-968-pev-loop-tamper-decoy-and-writers-bypass`, `BUG-982-shellscriptof-omits-eval-ce-heredoc`, `BUG-983-read-array-subscript-exec-bypass`, `BUG-984-repeated-output-flag-last-wins-bypass`, `BUG-985-python-m-unknown-module-early-read-bypass`, `BUG-986-attached-inline-interpreter-flags-bypass`, `BUG-987-validator-enclosing-regex-hardcodes-pev-c`, `BUG-988-subshell-pushd-popd-cd-dash-cwd-desync`, `BUG-989-xxd-double-dash-operand-bypass`, `BUG-990-readonly-exec-flags-env-hooks-bypass`, `BUG-991-entersession-wipes-reset-mark-on-failure`, `BUG-992-global-view-reset-fallback-cross-home-leak`, `BUG-993-panelist-owned-verdicts-poisoned-pre-commit`, `BUG-994-writetransaction-duplicate-append-drops-bytes`, `BUG-995-retry-breaker-snapshot-path-canonicalization`
- why_this_many: All 16 defects share the shell/host/guard/containment fence seam enforcing fail-closed runtime boundaries inside a bound case.
- not_split_because: Several fixes share `src/lib/shell.ts` and `src/hitl/egress.ts` helpers (`outputTargetsOf`, `targetDirectoriesOf`, `sedWriteTargets`), so landing them atomically avoids cross-change conflicts and repeated OpenSpec overhead.
- landing_order: 2 of 5 in Round 6 remediation.

## Change Focus

- primary owner: `packages/bizsim-pack/src/hitl/` + `src/host/` + `src/lib/shell.ts` + `src/lib/gates/pev.ts` + `src/lib/write.ts`
- seam: gate
- bounded question: Do egress, role, PEV tamper, workspace mark, transaction append, and retry-breaker fences fail closed and stay consistent across aliases, wrappers, and failure paths?
- adjacent contracts: `CHARTER.md` §10, §13, §17; `openspec/rejected/run.md` (`R-060`)
- evidence seam: `tests/hitl/*.spec.ts`, `tests/hitl/bash-differential.e2e.ts`, `tests/lib/host/*.spec.ts`, `tests/lib/run/transaction-matrix.spec.ts`, `tests/lib/gates/pev-contract.e2e.ts`
- not in scope: `BUG-996` (closed `不修`), `vendor/dsh/**`, parser/math bugs (Change 3), protocol/CLI bugs (Change 4), cockpit/client bugs (Change 5).
- triggered policies: `openspec/policies/simple-reliable-control.md`, `openspec/policies/zero-approval-runtime.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/{hitl,host,lib}/`
- discovery entry: `ctx.tools.guard()` / `runGate(runDir, 'pev')` / `bsim`
- earliest capture layer: `tests/hitl/*.spec.ts`, `tests/lib/host/*.spec.ts`, `tests/lib/run/*.spec.ts`, `tests/lib/gates/pev-contract.e2e.ts`
