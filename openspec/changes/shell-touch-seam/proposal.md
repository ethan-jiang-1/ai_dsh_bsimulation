# Proposal: shell-touch-seam

## Why

`packages/bizsim-pack/src/lib/shell.ts` previously exported 29 symbols (25 runtime values + 4 interfaces), and `packages/bizsim-pack/src/hitl/egress.ts` imported 18 low-level parser primitives (`shellStatements`, `shellCodeOnly`, `ansiCQuoteEnd`, `shellHeredocParts`, `shellHeredocSubstitutions`, `shellPipelines`, `shellScriptFilesOfStatement`, `shellStageOutputText`, `sedWriteTargets`, `sedUsesScriptFile`, `pythonModuleWriteInfo`, `plainOperands`, `redirectTargets`, `targetDirectoriesOf`, `RECURSIVE_COPY_FLAG`, `unwrapStatementHead`, `shellWriteTargets`, `hasOpaqueShellMetasyntax`) while hosting the traversal loop `shellCommandTouchesProtected` itself (`egress.ts:1229-1321`). Heredoc and statement indexing spanned both files, and two exports (`sedWriteTarget`, `shellSubstitutionBodies`) had zero external callers.

## 可观察断言

- 入口: `shellTouchesPath` / `answersWriteDecision` / `shellEgressDecision` / `evaluateHostToolGuard`（由 `ctx.tools.guard()` 调用）
- 看到: `shell.ts` 对外收窄为 12 个导出（6 个 runtime + 6 个 interface），`egress.ts` 仅 import `{ hasOpaqueShellMetasyntax, shellStatements, shellTouchesPath, shellWriteTargets }`（4 个 runtime）+ 2 个 interface；全部 `tests/hitl/*` allow/deny 判定保持 100% 等价
- 反例: 若任一 shell 解析绕过/fail-closed 边界退化（ANSI-C、brace overflow、heredoc substitution、`sh -c`/`eval`、script file、pipeline、opaque metasyntax、`cd`/`pushd`/`popd`），`tests/hitl/bash-differential.e2e.ts`、`egress.spec.ts`、`shell-parser-edge-cases.spec.ts`、`round8-shell-guard.spec.ts` 或 `host-role-guards.spec.ts` 立即转红

## What Changes

- 将 `shellCommandTouchesProtected` 整段 traversal（depth cap `> 3`、`hasOpaqueShellMetasyntax`、`>|` 归一化、`scanNestedSubstitutions`、`wrappedShellScript`、`evalScriptOf`、`redirectOnlyWords`、heredoc 展开与 shell-head heredoc body、`cd`/`pushd` cwd 跟踪、pipeline 破坏性阶段与 `printf | sh` 还原）移入 `packages/bizsim-pack/src/lib/shell.ts`，对外暴露单一查询 `shellTouchesPath(command, options): boolean`（附带 `ShellTouchesPathOptions`、`ShellStatementFacts`、`ShellStatementView`、`ShellScriptFile`、`PythonModuleWriteInfo` 类型）。
- 将 `shell.ts` 中的 19 个 egress/test 专属语法原语改为内部函数（`SHELL_EXPANSION_OVERFLOW_WORD`, `shellCodeOnly`, `ansiCQuoteEnd`, `RECURSIVE_COPY_FLAG`, `targetDirectoriesOf`, `targetDirectoryOf`, `pythonModuleWriteInfo`, `sedUsesScriptFile`, `plainOperands`, `redirectTargets`, `shellLiteralFileWrites`, `shellScriptFilesOfStatement`, `shellStageOutputText`, `sedWriteTargets`, `ShellHeredocPart`, `shellHeredocParts`, `shellHeredocBodies`, `shellHeredocSubstitutions`, `shellPipelines`），并删除 2 个零引用死导出（`sedWriteTarget`, `shellSubstitutionBodies`）。
- 保留 `shellWriteTargets`、`scanShellWriteTargets`（`trace-log.ts` / `tamper-audit.ts` / `role-guard.ts`）、`hasOpaqueShellMetasyntax`（`answersWriteDecision` unreadable 分支及 `platform/host-runtime` spec 命名）、`shellStatements` 与 `unwrapStatementHead`（`trajectory-diagnose.ts` 与 `envDoctoredCaseCli`）。
- 改写 `hitl/egress.ts` 通过 `shellTouchesPath` 与 `ShellStatementFacts`（含 `withoutInputRedirects` 与 `sedTargets`）施加受保护路径策略，移除 `egress.ts` 中重复的 `scanParenSpan`、`scanNestedSubstitutions`、`nestedShellBodies`、`wrappedShellScript`、`shellScriptIsDynamic`、`evalScriptOf`、`redirectOnlyWords`。
- 将 `tests/hitl/shell-parser-edge-cases.spec.ts` 全部 9 个内部 helper 用例与 `tests/hitl/round8-shell-guard.spec.ts` 3 个 `shellHeredocParts` 直测迁移到公开 API（`answersWriteDecision` / `shellTouchesPath` / `shellWriteTargets`），不丢任何边界场景。
- 明确不做：不扩静态 Bash 语法（R-060）；不加全仓 layering/no-circular 门禁；不改 `vendor/dsh`；不改 `platform/host-runtime` 既有 spec 文案（`skip_specs: true` + `x-conforms-to`）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files:
  - `packages/bizsim-pack/src/lib/shell.ts`
  - `packages/bizsim-pack/src/hitl/egress.ts`
  - `checks/mutants/run.ts`
  - `tests/hitl/shell-parser-edge-cases.spec.ts`
  - `tests/hitl/round8-shell-guard.spec.ts`
  - `tests/hitl/egress-edge-paths.spec.ts`
- Compatibility: allow/deny 行为、`BIZSIM_*` 错误码、拒绝文案、`shellWriteTargets`、`scanShellWriteTargets` 与 `hasOpaqueShellMetasyntax` 保持 100% 等价；仅收窄 `src/lib/shell.ts` 内部导出（无外部包消费者）。
- Acceptance: `tests/hitl/`（含 `egress.spec.ts`、`bash-differential.e2e.ts`、`shell-parser-edge-cases.spec.ts`、`round8-shell-guard.spec.ts`）、`spec-trace.spec.ts`、`module-surface.spec.ts`、`review-tamper-audit-v14.spec.ts`、`host-role-guards.spec.ts`、`build:pack`、`typecheck`、`lint` 全绿。

## Decomposition

- source_issue: `2026-12-27-shape-runtime-contracts`
- change_count: 4
- this_change: 4/4
- carried_issues: none
- why_this_many: 4 个独立契约面（cockpit read contract、run state/gate types、write-path 原子性、shell seam），各自对应不同 capability 与验收面，无法塞进单个 ≤2 capability / ≤4 requirement envelope。
- not_split_because: `shell-touch-seam` 只收口 `lib/shell.ts` ↔ `hitl/egress.ts` 单一触碰判定 seam 及直接消费其内部导出的 2 个 test 文件。
- landing_order: cockpit-contract-truth → state-truthful-types → write-path-atomicity → shell-touch-seam

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/shell.ts`
- seam: gate
- bounded question: 把 `shellCommandTouchesProtected` 归回 `lib/shell.ts` 并收窄其导出为窄查询后，是否保持 `egress.ts`、`role-guard.ts`、`trace-log.ts`、`tamper-audit.ts` 及全部 `tests/hitl/*` allow/deny 100% 等价？
- adjacent contracts: `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/hitl/role-guard.ts`, `packages/bizsim-pack/src/host/trace-log.ts`, `packages/bizsim-pack/src/lib/tamper-audit.ts`, `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`
- evidence seam: `tests/hitl/bash-differential.e2e.ts`, `tests/hitl/egress.spec.ts`, `tests/hitl/shell-parser-edge-cases.spec.ts`, `tests/hitl/round8-shell-guard.spec.ts`, `tests/lib/host/host-role-guards.spec.ts`
- not in scope: 扩展静态 Bash 语法（R-060）、全仓 layering/no-circular 规则、修改 `vendor/dsh`、`state-truthful-types` 或 `write-path-atomicity`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/shell.ts`
- discovery entry: `ctx.tools.guard()` → `evaluateHostToolGuard` → `answersWriteDecision` → `shellTouchesPath`
- earliest capture layer: deterministic unit/differential tests (`tests/hitl/`)
