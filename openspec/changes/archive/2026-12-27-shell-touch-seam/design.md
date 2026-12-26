# Design

## Context

- Checked rejected: `R-060`（禁止靠扩大静态 Bash 语法模型宣称完备；opaque 语法必须 fail closed）, `R-001`（`vendor/dsh` 严格只读）, `R-003`（零运行期三方依赖）。
- 涉及平面：deterministic software plane（`packages/bizsim-pack/src/lib/shell.ts` 与 `packages/bizsim-pack/src/hitl/egress.ts`）。
- 归属契约：`platform/host-runtime::The host half enforces egress, role isolation, and ParseGap fences monotonically via ctx.tools.guard()`（等价重构，`skip_specs: true`）。

## Goals / Non-Goals

- Goals:
  - 将 `shellCommandTouchesProtected` 的完整 traversal（含 heredoc / substitution / `sh -c` / `eval` / `cd` / pipeline / script file / depth cap / opaque fail-closed）收归 `packages/bizsim-pack/src/lib/shell.ts`。
  - 对外暴露 `shellTouchesPath(command, options): boolean`，让 `hitl/egress.ts` 与 `hitl/role-guard.ts` 仅传路径策略谓词，不再导入低层 tokenizer / heredoc / pipeline / sed / script-file 原语。
  - 删除零调用死导出，并将测试迁移至公开 API。
- Non-Goals:
  - 不扩展静态 Bash 语法覆盖（R-060）。
  - 不改变 `shellWriteTargets` / `scanShellWriteTargets` / `hasOpaqueShellMetasyntax` 对 `trace-log.ts`、`tamper-audit.ts`、`role-guard.ts` 及 `spec` 的既有契约。
  - 不动 `trajectory-diagnose.ts` 的只读诊断解析（因此保留 `shellStatements` / `unwrapStatementHead` 导出）。
  - 不引入全仓 layering / no-circular 门禁。

## Decisions

### 1. 导出面收窄前后对比（exact count）

| 指标 | Before | After | 变化 |
|---|---:|---:|---:|
| `shell.ts` 总导出（runtime + interface） | 29 | 12 | -17（-59%） |
| `shell.ts` runtime 值导出 | 25 | 6 | -19（-76%） |
| `shell.ts` interface 导出 | 4 | 6 | +2 |
| `egress.ts` 从 `lib/shell.ts` 导入的 runtime 符号 | 18 | 4 | -14（-78%） |

- **After — `shell.ts` runtime 导出（6）**：`shellTouchesPath`（新增）, `scanShellWriteTargets`, `shellWriteTargets`, `hasOpaqueShellMetasyntax`, `shellStatements`, `unwrapStatementHead`。
- **After — `shell.ts` interface 导出（6）**：`ShellTouchesPathOptions`（新增）, `ShellStatementFacts`（新增）, `ShellStatementView`（新增）, `ShellScriptFile`（补充可选 `sedTargets`）, `PythonModuleWriteInfo`, `ShellWriteTargetScan`。
- **Unexported 内部化（19 项：18 个 runtime + 1 个 interface）**：`SHELL_EXPANSION_OVERFLOW_WORD`, `shellCodeOnly`, `ansiCQuoteEnd`, `RECURSIVE_COPY_FLAG`, `targetDirectoriesOf`, `targetDirectoryOf`, `pythonModuleWriteInfo`, `sedUsesScriptFile`, `plainOperands`, `redirectTargets`, `shellLiteralFileWrites`, `shellScriptFilesOfStatement`, `shellStageOutputText`, `sedWriteTargets`, `ShellHeredocPart`（interface）, `shellHeredocParts`, `shellHeredocBodies`, `shellHeredocSubstitutions`, `shellPipelines`。（另删除 2 个零引用死导出：`sedWriteTarget`, `shellSubstitutionBodies`；共移除 21 个旧导出、新增 4 个新导出：29 - 21 + 4 = 12，其中 runtime 25 - 18 - 2 + 1 = 6，interface 4 - 1 + 3 = 6。）
- **After — `egress.ts` 导入**：`hasOpaqueShellMetasyntax`, `shellStatements`（仅用于 `envDoctoredCaseCli`）, `shellTouchesPath`, `shellWriteTargets` + `type ShellStatementFacts`, `type ShellStatementView`。

### 2. `shellTouchesPath` 与 `ShellStatementFacts` 契约

- `shellTouchesPath(command, { cwd, cases, matches, matchesStage })` 返回 `boolean`。
- `matches(statement, cwd, facts, recurse)` 的后两个参数可被简单调用方忽略（TS 参数可赋值性），允许未来调用方只传 `(statement, cwd) => boolean`。
- `ShellStatementFacts` 继承 `ShellStatementView` 并附带 `rawCommand`、`scriptFiles`（`sed` 脚本文件预先提取 `sedTargets`）、以及 `withoutInputRedirects`（单独按移除 `<`/`0<` 后的词序列计算 `ShellStatementView`，确保 `xxd -r -p < plan` 等重分类与原 `egress.ts` 完全逐字节等价）。
- `egress.ts` 通过闭包变量 `{ entry: ProtectedFile | null }` 接收命中的具体受保护条目（首次命中即短路返回，与原 `{ touched, entry }` 语义 100% 等价），避免将 `ProtectedFile` 领域类型泄漏进 `lib/shell.ts`。
- `egress.ts` 的 `archiveTargetDir` 对非 `rsync` head 保持 3 参数调用；`head === 'rsync'` 必须传入 `facts`（缺省抛出 `TypeError` fail-closed，绝不静默丢弃 `-t`/`--target-directory` 或重定向）。

### 3. 保留导出理由

- `shellStatements` / `unwrapStatementHead`：`lib/trajectory-diagnose.ts:852-853` 仍消费它们提取只读命令目标；`egress.ts` 的 `envDoctoredCaseCli` 需要在 `shellTouchesPath` 之前以 `BIZSIM_STATE_WRITE_DENIED` 拒绝 `DSH_HOME=/tmp bsim ...`。
- `hasOpaqueShellMetasyntax`：`answersWriteDecision` 的 `unreadable` 分支直接调用，且 `openspec/specs/platform/host-runtime/spec.md:62` 与 `tests/hitl/egress.spec.ts:642` 明确点名。
- `scanShellWriteTargets` / `shellWriteTargets`：`hitl/role-guard.ts`、`host/trace-log.ts`、`lib/tamper-audit.ts` 直接消费。

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `shellTouchesPath` / `answersWriteDecision` | `cwd` 缺省按 `''` 处理，无 `cases` 不匹配具体案路径（同原实现） | 未闭合 heredoc/引号/替换保持字面量；brace overflow（>256）与 opaque 语法 fail closed 返回 `true` / `deny` | 无 schema 版本分支；等价保持既有 `v1`/`v2+` 行为 | 保持既有 `PROTECTED_WRITE_FILES` 与 worker-owned 谓词 | 无跨调用可变状态（纯函数） | 无状态，每次独立求值 |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `shellTouchesPath` / `answersWriteDecision` | `scriptFiles` 经 `caseFiles(baseDir)` 读取（拒绝 symlink/越界），不可读非缺失脚本返回 `touched: true`（fail closed）；`cd`/`pushd` 经 `canonicalPath` 规范化 | `depth > 3`、opaque 语法、动态 `sh -c`/`eval` 脚本、未模型化多级 `| sh`、不可读脚本文件全部 fail closed |

## Alternatives

- 将 `PROTECTED_WRITE_FILES` 等业务规则一并搬入 `lib/shell.ts`：拒绝——会污染通用 shell 工具模块并打破 `hitl/` 作为政策唯一所有者的边界。
- 为 `withoutInputRedirects` 复用主语句的 `operands`/`redirectTargets`：拒绝——遇到 `xxd -r -p < plan` 或 `cat < >state.json` 会发生语义漂移；改为在 `buildStatementFacts` 里构造独立的 `withoutInputRedirects: ShellStatementView`。
- 删除 `shellStatements` 导出并在 `trajectory-diagnose.ts` 里复制一份 tokenizer：拒绝——制造第二事实源。
- Promote to openspec/rejected/: no (local module seam refactor; existing R-060 already covers static Bash grammar boundary)

## Risks / Trade-offs

- `shell.ts` / `egress.ts` 为高热区：已完整重放 `tests/hitl/`（11 个文件，含 `bash-differential.e2e.ts` 真实 `/bin/bash -c` oracle）、`tests/lib/host/host-role-guards.spec.ts`、`tests/lib/gates/review-tamper-audit-v14.spec.ts`、`tests/contracts/spec-trace.spec.ts`、`tests/contracts/module-surface.spec.ts`。
- `shell.ts` 的 `matches` 回调函数保留 4 个参数，以便同时服务零侵入简单谓词（2 参数）与 `egress.ts` 的完整语句事实判定（4 参数）。

## Migration Plan

none
