# Tasks

## 1. Shell Touch Seam Refactor

- [x] 1.1 Move `shellCommandTouchesProtected` traversal and substitution/wrapper/eval helpers into `packages/bizsim-pack/src/lib/shell.ts` behind `shellTouchesPath` (`ShellTouchesPathOptions`, `ShellStatementFacts`, `ShellStatementView`).
- [x] 1.2 Narrow `packages/bizsim-pack/src/lib/shell.ts` exports from 29 (25 runtime + 4 interfaces) to 12 (6 runtime + 6 interfaces), deleting dead exports `sedWriteTarget` and `shellSubstitutionBodies`, updating mutant `M65` in `checks/mutants/run.ts`, and rewiring `packages/bizsim-pack/src/hitl/egress.ts` to import 4 runtime symbols (`hasOpaqueShellMetasyntax`, `shellStatements`, `shellTouchesPath`, `shellWriteTargets`).
- [x] 1.3 Migrate `tests/hitl/shell-parser-edge-cases.spec.ts` (9 tests) and `tests/hitl/round8-shell-guard.spec.ts` (3 `shellHeredocParts` tests) to public APIs (`answersWriteDecision` / `shellTouchesPath` / `shellWriteTargets`) without dropping edge cases.

## 2. Verification & Closeout

- [x] 2.1 Real entry: `ctx.tools.guard()` → `evaluateHostToolGuard` → `answersWriteDecision` → `shellTouchesPath`; verified via real `/bin/bash -c` differential in `tests/hitl/bash-differential.e2e.ts` and `tests/lib/host/host-role-guards.spec.ts`.
- [x] 2.2 Falsifier: initial migrated `shell-parser-edge-cases.spec.ts` run caught exact quoting/echo-marker behavior before fixing test assertions; `build:pack` caught TS closure narrowing on `matchedEntry` before replacing with `{ entry }`.
- [x] Final verification & archive on master

## Delivery Record

- 外部行为: 等价重构；所有 shell allow/deny 判定、错误码、拒绝文案与 `trace-log.ts`/`tamper-audit.ts`/`role-guard.ts` 行为保持不变。
- 影响面: `_backlog/issues/2026-12-27-shape-runtime-contracts.md`, `packages/bizsim-pack/src/lib/shell.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, `checks/mutants/run.ts`, `tests/hitl/shell-parser-edge-cases.spec.ts`, `tests/hitl/round8-shell-guard.spec.ts`, `tests/hitl/egress-edge-paths.spec.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: shell ParseGap 绕过、heredoc/substitution 失步、opaque 语法未 fail closed、脚本文件/管道漏判、导出断链
- 选层理由: `tests/hitl/`（含真实 `/bin/bash -c` differential e2e）直接覆盖最低真入口与真 oracle；`tests/contracts/module-surface.spec.ts` 与 `spec-trace.spec.ts` 守住导出面与 spec 追溯。
- 台阶: 2
- 实际跑了什么: `pnpm build:pack` (PASS); `pnpm exec tsx checks/mutants/run.ts --only M65` (1/1 KILLED); `pnpm exec vitest run tests/cli/concurrency.e2e.ts` (16/16 PASS); `pnpm verify:closeout -- --base a52bb4ef` PASS (`verify --strict-warnings` 32/32, `runtime/reports/verify/2026-12-26T21-47-31-849Z.json`; full `pnpm test` 393/393 files, 3724/3724 tests: `checks=123 spec=192 e2e=77 entry=1`); `pnpm openspec:check` PASS
- 证据坐标: `tests/hitl/bash-differential.e2e.ts`, `tests/hitl/egress.spec.ts`, `tests/hitl/shell-parser-edge-cases.spec.ts`, `tests/hitl/round8-shell-guard.spec.ts`, `tests/lib/host/host-role-guards.spec.ts`, `tests/lib/gates/review-tamper-audit-v14.spec.ts`
- 先红检查: `build:pack`（`egress.ts` `matchedEntry` TS2339 narrowing）与首轮 `tests/hitl/shell-parser-edge-cases.spec.ts`（2 项迁移断言修正）均先红后绿。
- 未执行的检查: `pnpm test:mutants` (full baseline at release), `test:client:whole`, `test:page:dsh`.
- 删除项: `packages/bizsim-pack/src/lib/shell.ts` 总导出 29（25 runtime + 4 interfaces）→ 12（6 runtime + 6 interfaces，runtime -19 / -76%）：内部化 19 项（18 runtime + 1 interface：`SHELL_EXPANSION_OVERFLOW_WORD`, `shellCodeOnly`, `ansiCQuoteEnd`, `RECURSIVE_COPY_FLAG`, `targetDirectoriesOf`, `targetDirectoryOf`, `pythonModuleWriteInfo`, `sedUsesScriptFile`, `plainOperands`, `redirectTargets`, `shellLiteralFileWrites`, `shellScriptFilesOfStatement`, `shellStageOutputText`, `sedWriteTargets`, `ShellHeredocPart`, `shellHeredocParts`, `shellHeredocBodies`, `shellHeredocSubstitutions`, `shellPipelines`），删除 2 项零调用死导出（`sedWriteTarget`, `shellSubstitutionBodies`）；`egress.ts` runtime 导入 18 → 4，并删除重复的 `scanParenSpan`, `scanNestedSubstitutions`, `nestedShellBodies`, `wrappedShellScript`, `shellScriptIsDynamic`, `evalScriptOf`, `redirectOnlyWords` 与 `statementHead`。
- 归属文件: `_backlog/issues/2026-12-27-shape-runtime-contracts.md`, `packages/bizsim-pack/src/lib/shell.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, `checks/mutants/run.ts`, `tests/hitl/shell-parser-edge-cases.spec.ts`, `tests/hitl/round8-shell-guard.spec.ts`, `tests/hitl/egress-edge-paths.spec.ts`, `openspec/changes/shell-touch-seam/.openspec.yaml`, `openspec/changes/shell-touch-seam/proposal.md`, `openspec/changes/shell-touch-seam/design.md`, `openspec/changes/shell-touch-seam/tasks.md`

## Deviation Register

- none: 保留 `shellStatements`/`unwrapStatementHead`（供 `trajectory-diagnose.ts` 与 `envDoctoredCaseCli`）、`hasOpaqueShellMetasyntax`（`answersWriteDecision` unreadable 分支与 `platform/host-runtime` spec 命名）、`scanShellWriteTargets`/`shellWriteTargets`（供 `role-guard.ts`/`trace-log.ts`/`tamper-audit.ts`），均在 `design.md` 说明边界。
