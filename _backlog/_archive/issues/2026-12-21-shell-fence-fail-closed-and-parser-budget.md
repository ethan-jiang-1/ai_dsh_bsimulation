---
status: 已结
opened: 2026-12-21
type: Task
review: agent
reviewed: 2026-12-21
reviewer: subagent:7fffd08d-5584-495a-8838-5c04814885b4
review_note: AC1: shell.ts hasOpaqueShellMetasyntax wired in egress.ts+role-guard.ts (tests/hitl/egress.spec.ts + bash-differential.e2e.ts); AC2: R-060 registered in openspec/rejected/run.md and platform/host-boundary delta merged; AC3: parse-budget.ts (20/20 lines covered), session-log.ts 4 zstd loops unified, ingest-pdf.ts step budget wired; AC4: pnpm verify:closeout PASS (32 gates, spec 169/1638, e2e 68/644) and subagent:7fffd08d APPROVE
---

# Issue: shell-fence-fail-closed-and-parser-budget

## 问题与期望结果

Round 3 的 11 个 P0 中有 10 个来自两个无界架构黑洞：
1. `shell.ts`（1,834 行）+ `egress.ts`（1,698 行）+ `role-guard.ts`（618 行）试图静态模拟任意图灵完备 Bash 的写目标（`BUG-910..916`，7 P0）。只要继续按黑名单补语法特例，每轮都能用 `<(`/`>(`、`${!`、`exec` FD 重定向、`declare -n`、`alias`、函数定义或动态命令头再次绕过。
2. 零依赖解析器（`session-log.ts`、`ingest-pdf.ts`）缺少统一底层预算原语（`BUG-928..937`，3 P0 + 7 P1/P2），`session-log.ts` 有 4 处各自编写的 zstd 解压循环，导致 `BUG-860` 的总预算漏改 `readSessionHeader`（`BUG-931`）。

期望结果：
- 在受管 case 内，对无法静态可靠判定的动态/元编程 Bash 构造一律 fail-closed 拒绝，并登记 `R-060` 禁止继续扩展开放式 Bash 模拟。
- 新建统一 `parse-budget.ts` 原语，将 `session-log.ts` 的 4 处 zstd 解压循环收口为单一有界帧迭代器，并在 `ingest-pdf.ts` 的关键解析循环统一计费输出字节与步数预算。

## 当前情况

- `shellCommandTouchesProtected` 与 `role-guard.ts` 未在入口统一拦截 `<(`/`>(`、`${!`、`exec` FD 重定向、`declare -n`/`typeset -n`/`local -n`/`alias`/`shopt`/`enable`、函数定义及动态命令头。
- `session-log.ts` 在 `decompressZstdFrames`、`forEachSessionEvent`、`forEachSessionHeadEvent`、`readSessionHeader` 各自实现 frame 循环，预算语义漂移。
- `ingest-pdf.ts` 使用私有的 `PdfTextBudget` 且缺少循环步数上限。

## 未决问题

无（repo owner 已拍板采用 fail-closed 动态 Bash 边界 + 统一 `ParseBudget` 原语）。

## 下一步

移至 `待落地` 并创建 OpenSpec change `shell-fence-fail-closed-and-parser-budget`（`platform/host-boundary` delta + `R-060`）。

## 方案与取舍

- 已核查 `openspec/rejected/`（`R-001`, `R-003`, `R-023`, `R-024`）与 `openspec/triggers.md`：零运行时依赖约束（`R-003`）保持不变，不引入外部 PDF/zstd/shell parser 依赖；不触碰 `vendor/dsh`（`R-001`）。
- 新增 `R-060`（`openspec/rejected/run.md`）：拒绝继续为受管 case 无限扩展静态 Bash 模拟器；取而代之的是对动态/元编程 Bash 语法 fail-closed，复杂修改引导至 `bsim` CLI 或精确路径守卫工具。
- 未直接将所有 shell 命令收紧到仅 `bsim`：非受限 case 中仍需保留简单只读命令与受管工作目录常规操作（如 `B01..B13`）。

## 验收标准

- AC1: `shell.ts` 导出 `hasOpaqueShellMetasyntax(command)`（仅扫描 `shellCodeOnly`），并在 `egress.ts` 与 `role-guard.ts` 中对 `<(`/`>(`、`${!`、`exec` FD 重定向、`declare -n`/`typeset -n`/`local -n`/`alias`/`shopt`/`enable`、函数定义与动态命令头 fail-closed 拒绝；所有既有 benign shell 用例（`B01..B13` 等）保持通过。
- AC2: `openspec/rejected/run.md` 登记 `R-060`，`openspec/specs/platform/host-boundary/spec.md` 通过 delta spec 记录动态/元编程 Bash fail-closed 契约且 `docs/reference/spec-trace.md` 保持 1:1。
- AC3: 新增 `packages/bizsim-pack/src/lib/parse-budget.ts`（100% 覆盖），`session-log.ts` 的 4 处 zstd 解压循环收口至单一 `forEachBoundedZstdFrame` 并强制总输出预算，`ingest-pdf.ts` 复用 `createParseBudget` 强制输出与步数预算。
- AC4: 新增真实 `/bin/bash -c` 差分攻击回归与 `tests/lib/evidence/parse-budget.spec.ts`，通过 `pnpm build:pack && pnpm verify:closeout && pnpm test:coverage` 与独立 reviewer 复核。

## Change map

- change_count: 1
- changes: shell-fence-fail-closed-and-parser-budget
- why_this_many: 同一防黑洞加固合同（关闭无限 Bash 模拟与无界解析循环两个 P0 源头），可在一个有界 `platform/host-boundary` change 内一起验证并归档。
- not_split_because: 两者共同构成 Track 1（第 1 层架构防黑洞），改动面正交且体量小，拆开会徒增重复验证与归档开销。
- landing_order: 1/1

## 落地关联

- change: `shell-fence-fail-closed-and-parser-budget` (archived 2026-12-21)
