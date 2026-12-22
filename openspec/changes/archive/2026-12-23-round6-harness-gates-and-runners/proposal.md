# Proposal: round6-harness-gates-and-runners

## Why

Round 6 found 12 repository-side verification defects (`BUG-1049..1060`: 5 P0, 7 P1) where static gates could be bypassed via ordinary JS/TS syntax (side-effect imports, `require()`, dynamic `import()`, `import.meta.resolve`, aliased/destructured/bracket `fs` & `process.env`, block-comment `@ts-*`, fake `Error`/`Service` bindings, appended Oxlint overrides, `${HOME}/.dsh` / `--port=3080`, single-letter `catch (e)` substring hits), plus three runner defects (`lane-router.ts` stripping line 1's porcelain space and misrouting `scaffold/*.md` as `docs`, `mutants/run.ts` collapsing spawn errors into `KILLED` and ignoring `--flag=val`/unknown flags, and `run-silent.sh` orphaning the watchdog `sleep` and racing exit-1 into exit 124).

## 可观察断言

- 入口: `pnpm verify` (`host-boundary`, `document-only`, `verify-client-domain-graph`, `verify-plugin-entry-exports`, `static-shapes`, `baseline-guard`, `dev-isolation`), `tools/dev/lane-router.ts`, `checks/mutants/run.ts`, `tools/dev/run-silent.sh`
- 看到: 全部 12 类绕过/误路由/假杀/孤儿进程均被确定性拦截或正确处理，仓库存量代码与 `tests/checks/` 全绿
- 反例: 任一修复被反向回退后，对应的 `tests/checks/**/*.test.ts` 回归测试立刻变红

## What Changes

- AST-normalize `host-boundary.ts`, `verify-client-domain-graph.ts`, `verify-plugin-entry-exports.ts`, `document-only.ts` (`no-raw-case-fs`, `no-ambient-default-in-destructive-cli`, `no-silent-error-collapse`).
- Reject block-comment `@ts-*` suppressions in `static-shapes.ts` and appended disabling overrides in `baseline-guard.ts`.
- Harden `dev-isolation.ts` for `${HOME}/.dsh`, `homedir()` + `.dsh` (with explicit 4-file guard-only allowlist), and `--port=3080` / `--port  3080`.
- Preserve line-1 porcelain status space in `lane-router.ts`, distinguish runner errors (`INVALID`) and parse `--flag=val`/unknown flags in `checks/mutants/run.ts`, and trap watchdog `sleep` + use an explicit timeout flag file in `tools/dev/run-silent.sh`.
- 明确不做：不改动 `packages/bizsim-pack/` 运行时代码、`vendor/dsh/` 或既有基线数值。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `checks/gates/host-boundary.ts`, `checks/gates/document-only.ts`, `checks/gates/verify-client-domain-graph.ts`, `checks/gates/verify-plugin-entry-exports.ts`, `checks/gates/static-shapes.ts`, `checks/gates/dev-isolation.ts`, `checks/quality/baseline-guard.ts`, `checks/mutants/run.ts`, `tools/dev/lane-router.ts`, `tools/dev/run-silent.sh`
- Compatibility: strictly tighter repo checks; zero shipped pack change.
- Acceptance: `tests/checks/` targeted suites + `pnpm openspec:check` + `pnpm backlog:prove-red --batch` + independent subagent review.

## Decomposition

- source_issue: `BUG-1049-host-boundary-regex-import-bypasses`
- change_count: 1
- this_change: none
- carried_issues: `BUG-1050-lane-router-porcelain-trim-corrupts-path`, `BUG-1051-document-only-raw-case-fs-bypasses`, `BUG-1052-destructive-cli-ambient-default-bypasses`, `BUG-1053-client-domain-graph-import-bypasses`, `BUG-1054-silent-error-collapse-substring-bypass`, `BUG-1055-static-shapes-block-comment-ts-suppression`, `BUG-1056-baseline-guard-appended-oxlint-override`, `BUG-1057-mutants-runner-false-kill-and-flag-parse`, `BUG-1058-plugin-entry-exports-syntactic-base-bypass`, `BUG-1059-dev-isolation-literal-bypass`, `BUG-1060-run-silent-watchdog-sleep-orphan`
- why_this_many: All 12 defects share one repo-side verification/runner seam (`checks/` + `tools/dev/`) with zero shipped `packages/bizsim-pack/` edits.
- not_split_because: Fixing the harness gates and runners together once avoids repeated OpenSpec overhead and makes subsequent Round 6 pack changes trustworthy.
- landing_order: 1 of 5 in Round 6 remediation (lands before pack changes so `lane-router`, `mutants`, `run-silent`, and static gates are sound).

## Change Focus

- primary owner: `checks/gates/` and `tools/dev/`
- seam: gate
- bounded question: Do repo static gates, lane routing, mutant execution, and `run-silent.sh` fail closed on non-canonical syntax and execution errors?
- adjacent contracts: `CHARTER.md` §1, §12, §14, §15
- evidence seam: `tests/checks/**`
- not in scope: `packages/bizsim-pack/**`, `vendor/dsh/**`
- triggered policies: `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/gates/` + `tools/dev/`
- discovery entry: `pnpm verify` / `pnpm test:checks`
- earliest capture layer: `tests/checks/**/*.test.ts`
