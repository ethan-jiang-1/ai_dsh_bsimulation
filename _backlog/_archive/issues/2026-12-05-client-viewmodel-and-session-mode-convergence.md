---
status: 已结
opened: 2026-12-05
type: Task
review: agent
reviewed: 2026-12-05
reviewer: subagent:6c7bdcc9-3bc3-415a-8761-e2eac9e69d9c
review_note: AC1: packages/bizsim-pack/src/client/view-model.mjs + packages/bizsim-pack/src/client/README.md + checks/quality/coverage-baseline.json PASS; AC2: packages/bizsim-pack/src/client/surfaces/{brief,decision-studio,process,ambient,viewer-lock}.mjs + tests/contracts/cockpit-surface-parity.spec.mjs PASS; AC3: packages/bizsim-pack/src/client/async-guard.mjs + packages/bizsim-pack/src/client/surfaces/{cases,intake-actions}.mjs PASS; AC4: tests/contracts/cockpit-view-model.spec.mjs + checks/mutants/run.mjs (M60/M61) PASS; AC5: packages/bizsim-pack/client/client.js + pnpm test:client:whole + pnpm test:page + pnpm openspec:check + pnpm verify:fast PASS
---

# Issue: 收口客户端单一视图模型、SessionMode 能力矩阵与标准异步原语

## 问题与期望结果

[2026-12-05-ui-ux-regression-prevention](../../research/2026-12-05-ui-ux-regression-prevention/README.md) 表明，Wave 3 45 张 UI/UX 缺陷中有约 **67%（F2 13 张 + F3 8 张 + F4 5 张 + F5 4 张）** 来自客户端三处结构分散：

1. **多面各自解读投影真值**：`brief.mjs`、`decision-studio.mjs`、`process.mjs`、`ambient.mjs` 各自独立读取 `projection` / `processDetail` / `studioDetail` 的 `errors`、`conditions`、`readiness`、`ask.hitl`，造成修一处漏五处、推荐标签泄露与错乱状态优先级。
2. **分散的 `session.blank` / `readonly` 判断**：诱发 `BUG-549 → 562 → 591 + 592` 二阶补丁链，只读查看器能力边界未收口到一张状态能力表。
3. **重复手写的异步竞态/超时守卫**：`cases.mjs`、`intake-actions.mjs` 各自实现加载锁定与过期回调拦截，缺少标准 `LatestOnly` 原语。

期望结果：在 Issue 1 建立的横向不变量矩阵保护下，把客户端收敛为**单一视图模型 `deriveCaseViewModel`**、**封闭四态 `SessionMode` 能力矩阵**与**标准 `createLatestAction` 异步原语**，并配齐针对新防线的变异体。

## 当前情况

- `packages/bizsim-pack/src/client/surfaces/*.mjs` 各自重复计算 `not_ready` / `errors` / `conditions` / `canDraft` / `canResumePending`。
- `packages/bizsim-pack/src/client/async-guard.mjs` 仅 27 行（只有基础 generation 计数，缺少统一 `createLatestAction` busy/timeout/stale-drop 封装）。
- `checks/mutants/run.mjs` 尚未对统一视图模型与模式锁边界登记变异体。

## 未决问题

- none（按调研结论顺序推进第二张架构收敛卡）。

## 下一步

待 `ui-real-seam-tooling-and-invariant-oracles` 归档后，通过 `pnpm openspec:new client-viewmodel-and-session-mode-convergence --issue 2026-12-05-client-viewmodel-and-session-mode-convergence --conforms-to "cockpit/ui::Decision view and brief surface present evidence, countercase, and HITL cues"` 开立变更并实施、复核、归档。

## 方案与取舍

已排查 `openspec/rejected/{cockpit,repo}.md` 与 `openspec/triggers.md`：
- 遵守 `R-037` / `R-041` / `R-043`：保持只读客户端、ESM 模块图（单模块 <= 400 行并登记在 `src/client/README.md`）以及不向顶层 `inject` 加可选服务。
- 遵守 `R-053`：客户端新增的 `view-model.mjs` 在 `checks/quality/coverage-baseline.json` 中设置严格未覆盖上限（`maxUncovered <= 4`），不放宽任何既有文件基线。
- 保持对外 UI 与投影行为 100% 兼容（`x-conforms-to` 内部结构收敛），由 Issue 1 的 `cockpit-surface-parity.spec.mjs`、`dsh-whole-client.vitest.ts` 与 `dom-replay.mjs` 共同护航。

## 验收标准

- AC1: 在 `packages/bizsim-pack/src/client/` 下新增 `view-model.mjs`（<= 400 行，登记于 `packages/bizsim-pack/src/client/README.md` 与 `checks/quality/coverage-baseline.json`），提供封闭四态 `deriveSessionMode` / `sessionCapabilities`（`blank_intake | live_case | readonly_viewer | readonly_resumable_hitl`）及统一 `deriveCaseViewModel`。
- AC2: `surfaces/{brief,decision-studio,process,ambient,viewer-lock}.mjs` 接入 `view-model.mjs`，消除各自重复的推荐泄露判断、错误/加载优先级与零散 `readonly` 分支，且所有模块保持 `<= 400` 行。
- AC3: 扩充 `packages/bizsim-pack/src/client/async-guard.mjs` 提供 `createLatestAction({ timeoutMs })`，并在 `surfaces/cases.mjs` 与 `surfaces/intake-actions.mjs` 复用。
- AC4: 在 `tests/contracts/` 下新增 `cockpit-view-model.spec.mjs` 覆盖四态矩阵、ViewModel 派生优先级与 `createLatestAction`；并在 `checks/mutants/run.mjs` 注册针对客户端视图模型的 2 个机制变异体且全部击杀。
- AC5: 重新构建 `packages/bizsim-pack/client/client.js`，`pnpm verify --strict-warnings`、`pnpm test:coverage`、`pnpm test:client:whole`、`pnpm test:page`、`pnpm test:mutants` 与 `pnpm openspec:check` 全绿。

## Change map
- change_count: 1
- changes: client-viewmodel-and-session-mode-convergence
- why_this_many: 客户端视图模型、`SessionMode` 能力矩阵与标准异步原语同属客户端结构收口，均在 `packages/bizsim-pack/src/client/` 内以契约等价方式原子落地。
- not_split_because: `view-model.mjs` 与其唯一消费者改造及变异体校验同属同一架构收敛闭环。
- landing_order: 1. client-viewmodel-and-session-mode-convergence

## 落地关联

- change: `client-viewmodel-and-session-mode-convergence` (archived 2026-12-05)
