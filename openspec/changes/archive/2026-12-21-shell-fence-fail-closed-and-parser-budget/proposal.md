# Proposal: shell-fence-fail-closed-and-parser-budget

## Why

Round 3 的 11 个 P0 中有 10 个来自两个无界架构黑洞：其一是静态模拟任意图灵完备 Bash 的黑名单解析器（`BUG-910..916`，7 P0，`shell.ts` + `egress.ts` + `role-guard.ts` 共 4,150 行），其二是零依赖解析器缺少统一底层预算原语（`BUG-928..937`，3 P0 + 7 P1/P2，其中 `session-log.ts` 的 4 处独立 zstd 循环导致 `BUG-931` 漏改）。继续按特例堆补丁只会不断开出新的绕过面。

Source issue: [`_backlog/issues/2026-12-21-shell-fence-fail-closed-and-parser-budget.md`](../../../_backlog/issues/2026-12-21-shell-fence-fail-closed-and-parser-budget.md).

## 可观察断言

- 入口: 受管 BizSim case 内的 `bash` 工具守卫（`answersWriteDecision` / `evaluateHostToolGuard`）以及 `session-log.ts` / `ingest-pdf.ts` 解析入口
- 看到: 含 `<(`/`>(`、`${!`、`exec` FD 重定向、`declare -n`/`typeset -n`/`local -n`/`alias`/`shopt`/`enable`、函数定义或动态命令头的 shell 命令在受管 case 内直接 fail-closed 拒绝，常规简单命令（`B01..B13` 等）继续放行；多帧 zstd 日志与 PDF 解码均走统一 `ParseBudget` 并强制总输出/步数上限
- 反例: 删除 `hasOpaqueShellMetasyntax` 调用或去掉 `forEachBoundedZstdFrame` 内的 `budget.chargeOutput`，`tests/hitl/bash-differential.e2e.ts` 新增攻击样本与 `tests/lib/evidence/parse-budget.spec.ts` 立即变红

## What Changes

- 在 `packages/bizsim-pack/src/lib/shell.ts` 新增 `hasOpaqueShellMetasyntax(command)`（仅扫描 `shellCodeOnly`），并在 `egress.ts` 与 `role-guard.ts` 中 fail-closed 拒绝动态/元编程 Bash 构造。
- 在 `openspec/specs/platform/host-boundary/spec.md` 修改 `The host half enforces egress, role isolation, and ParseGap fences monotonically via ctx.tools.guard()`，明文记录动态/元编程 Bash fail-closed 契约。
- 在 `openspec/rejected/run.md` 登记 `R-060`，禁止继续为受管 case 无限扩展静态 Bash 模拟器。
- 新建 `packages/bizsim-pack/src/lib/parse-budget.ts`，将 `session-log.ts` 的 4 处 zstd 帧解压循环收口为单一 `forEachBoundedZstdFrame`，并在 `ingest-pdf.ts` 复用 `createParseBudget` 强制输出与步数预算。
- 明确不做：不新增运行时 npm 依赖（遵守 `R-003`）；不修改 `vendor/dsh`（遵守 `R-001`）；不移除常规只读命令与受管工作目录常规操作。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `platform/host-boundary`: 明确动态/元编程 Bash 构造在受管 BizSim case 内 fail-closed 拒绝，并保留既有常规命令放行行为

## Impact

- Owner files: `packages/bizsim-pack/src/lib/shell.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/hitl/role-guard.ts`, `packages/bizsim-pack/src/lib/parse-budget.ts`, `packages/bizsim-pack/src/lib/session-log.ts`, `packages/bizsim-pack/src/lib/ingest-pdf.ts`, `openspec/rejected/run.md`
- Compatibility: 既有合法只读与简单工作目录命令保持兼容；动态元编程 Bash 语法改为显式拒绝并提示走 `bsim` CLI 或受守卫工具
- Acceptance: `pnpm build:pack && pnpm verify:closeout && pnpm test:coverage` + 独立 subagent reviewer

## Decomposition

- source_issue: `2026-12-21-shell-fence-fail-closed-and-parser-budget`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: 同一防黑洞加固合同（关闭无限 Bash 模拟与无界解析循环两个 P0 源头），共享 `platform/host-boundary` 守卫验收与一次归档。
- not_split_because: 改动正交且有界，拆成两个 change 只会重复跑全套验证与归档。
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/shell.ts` + `packages/bizsim-pack/src/lib/parse-budget.ts`
- seam: gate
- bounded question: 如何在零外部依赖下彻底封死动态 Bash 元语法长尾与多处 zstd/PDF 循环预算漂移？
- adjacent contracts: `run/evidence`（session-log 读取）、`run/gates`（ingest-pdf）
- evidence seam: `tests/hitl/bash-differential.e2e.ts` + `tests/hitl/egress.spec.ts` + `tests/lib/evidence/parse-budget.spec.ts`
- not in scope: 全量重排 `shell.ts` 旧代码、引入外部 PDF/shell/zstd 依赖、删除 `bsim` CLI 外常规只读命令
- triggered policies: `CHARTER.md` §1, §2, §3, §12, §14

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/shell.ts` + `packages/bizsim-pack/src/lib/parse-budget.ts`
- discovery entry: `docs/reference/spec-trace.md` (`platform/host-boundary`)
- earliest capture layer: `spec` / `e2e`（`bash-differential.e2e.ts` 与 `parse-budget.spec.ts`）
