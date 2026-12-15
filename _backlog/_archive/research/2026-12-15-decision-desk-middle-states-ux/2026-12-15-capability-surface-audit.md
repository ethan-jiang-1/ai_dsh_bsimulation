---
topic: decision-desk-middle-states-ux
intent: 实证底座 ③：核对 UX v8 之后已交付能力在投影、客户端与决策台可见面上的落点，区分「不上 UI」「投影缺字段」「有数据未渲染」，为晋升 Issue 提供精确源码坐标。
---

# 实证底座 ③：后 v8 已交付能力 → 决策台可见面源码审计

> 审计口径：`0.6.5`（[packages/bizsim-pack/package.json](../../../../packages/bizsim-pack/package.json)）。本文与[状态与 DSH 骨架审计](2026-12-15-not-ready-state-audit.md)互补；落地方案见[总设计定稿](decision-desk-middle-states-ux.md)及驾驶舱卡 [2026-12-15-ux-v9-decision-desk-and-resilient-cockpit](../../../issues/2026-12-15-ux-v9-decision-desk-and-resilient-cockpit.md)。
> 下文 `src/`、`scripts/` 相对路径默认归属 `packages/bizsim-pack/`；`tests/`、`openspec/` 为仓库根路径。

## 0. 核心结论

- v8 后新增能力大多优先落在了 agent / CLI / gate 层；驾驶舱投影仅扩展了 `detail=studio`（method、sources、cashflow）、`detail=process` 的 sessionQuery 子代理来源以及 `run.schema`。
- 最高影响的 5 个缺口：① **候选确认集与 PEV-C 对比不进投影**；② **方法身份不进头部，且 `STUDIO_LABS` 在 `not_ready` 下被整体屏蔽**；③ **`research/plan.json` 不进投影且 `source.readiness`（`reference_only`/`evidence_ready`）被客户端类型丢弃**；④ **包兼容 / `closed_unpublished` / `accepted_working_view` 状态缺投影解释**；⑤ **`bizsim_calc`/`bizsim_state`/`bizsim_check` 缺乏专用 `tool.call.toolview` 卡片**。

## 1. 用户相关能力现状清查表

| 能力 | 契约/所有者 | 代码入口 | 用户可见入口 | 判定 |
|---|---|---|---|---|
| `SimulationMethod` 注册表 + `state.simulation`（v12） | `run/gates` | `src/shared/methods/{types,registry}.ts`；`src/lib/state.ts:49,160-165,273-278` | 仅 `detail=studio` 的 `method` 选 lab（`src/cockpit/studio.ts:353-370`；`src/client/decision/decision-studio.tsx:174-176`）；名字/版本不显示 | 投影局部有、主界面无 |
| `what-if` 方法 | `run/gates` | `src/client/decision/studio-labs.tsx:27-131`；`src/shared/methods/what-if.ts` | Decision Desk 的 WhatIfLab，仅 ready 且有 drivers 时 | 已反映但被门禁屏蔽 |
| `multi-period-cashflow` | `artifacts/scenarios` | `src/shared/methods/multi-period-cashflow.ts`；`src/lib/methods/multi-period-cashflow.ts` | 仅 CashflowLab 与 `detail=studio` | 部分反映 |
| `STUDIO_LABS` | `cockpit/ui` | `src/client/decision/studio-labs.tsx:134-158` | 按 `studio.method` 派发；未知/无数据回 `null` | 已接线但缺未就绪占位 |
| typed tools `bizsim_calc/state/check` | `agent/orchestration` | `src/host/typed-tools.ts:10,594` | 无 `tool.call.toolview` key；客户端只注册 4 个子代理（`src/client/expert/tool-views.tsx:408-425`） | UI 缺失 |
| public research 计划与批准 | `run/protocol` | `src/lib/research.ts:158-180`；`scripts/bsim/commands/research.ts` | Process HITL 历史只显示 `research_approve` 行；`research/plan.json` 不投影 | 投影缺 |
| research 产物与 source 可信状态 | `artifacts/basis` | `src/cockpit/studio.ts:218-239`；客户端类型只留 id/locator（`src/client/contract/types.ts:299-302`） | 只在悬停看 id/locator（`src/client/decision/charts.tsx:96-146`）；`readiness: reference_only/evidence_ready` 被丢弃 | 投影有、客户端丢弃 |
| Basis / `formula_ref` / digest 绑定 | `run/evidence`；`artifacts/decision-brief` | `src/cockpit/projection.ts:711-714`；`src/client/decision/studio-labs.tsx:78` | 仅在 tooltip 显示；`source_digest` 投影后客户端无读取 | 技术细节隐藏 |
| scenarios 矩阵 & expert panel | `artifacts/scenarios`；`artifacts/expert-panel` | `src/cockpit/studio.ts:241-317`；`src/client/decision/decision-studio.tsx:322-324` | ScenariosCard 与 PanelSpectrumMatrix | 就绪时已反映，未就绪时被掩盖 |
| candidates / PEV | `run/protocol`；`artifacts/candidate-plan` | `src/cockpit/projection.ts:288-397,587-605`；`src/cockpit/process.ts:53,217` | PEV 摘要在 Process；客户端 `types.ts` 删掉 `candidate` 且无候选比较列表 | 投影可取、汇总与客户端缺 |
| pack accept / migrate / schema 漂移 | `run/lifecycle`；`run/gates` | `scripts/bsim/commands/compat.ts:13`、`migrate.ts:33`；`src/cockpit/projection.ts:84,690` | `run.schema` 投影后没人读；`agent_pack` / `pack_accept` 不进投影 | 漂移不可见 |
| sessionQuery / live 子代理树 | `cockpit/projection` | `src/cockpit/routes.ts:165-219` | Process 打开子代理按钮与 Expert 卡 | 已反映（扁平） |
| FINAL / publish | `run/evidence` | `src/lib/publish.ts:110-117`；`src/lib/state.ts:55` | 仅 FINAL 链接；`closed_unpublished` 与 `accepted_working_view` 未区分 | 部分反映 |
| run-settings | `cockpit/projection` | `src/shared/contracts.ts:300-310`；`src/client/settings/settings.tsx:205-209` | pace / evidence / output / locale | 已反映（不应加方法切换） |

## 2. 现有客户端表面职责 vs 缺失项

| 表面 | 当前渲染范围 | 缺失项（供 UX v9 三切片补齐） |
|---|---|---|
| `src/client/decision/decision-studio.tsx` | readiness 门在 `:463-487`；hero / lab / panel / scenarios / crux / against / ask / 证据计数 | **漏渲染** `ValidationConditions`、`crux.status`、`crux.falsifier`、`gaps.impact`；未就绪整页丢弃已有内容与 `STUDIO_LABS` |
| `src/client/decision/brief.tsx` | Brief 壳 `:40-178`；`briefDocument` `:206-403`（含 `ValidationConditions`） | 与 `decision-studio.tsx` 80% 重复；`onOpenDecision`（`:271`）从未接线是死代码 |
| `src/client/cases/cases.tsx` | 预览仅调 `briefDocument`/`briefNotReady`（`:91-111`） | 空白历史查看器无法在主画布打开 `DecisionView` 时，`Cases` 预览需兜底完整只读案卷 |
| `src/client/ambient/ambient.tsx` | chip 摘要/活性 `:74-93`；dock 需求 `:198-310`；`DeliverableTurnCard` `:367-438` | `DecisionView` 下 `ui-goal` `GoalBar` 仍残留；`DeliverableTurnCard` 与原生 `ui-deliverables` 重复 |
| `src/client/expert/tool-views.tsx` | 仅注册 4 个子代理 key（`:408-425`） | 缺 `bizsim_calc`、`bizsim_state`、`bizsim_check` 三个原生 tool view |

## 3. Top 5 缺口（由 UX v9 驾驶舱 Issue 切片承接）

1. **H1/H2 候选比较集与 PEV-C verdict** → 进只读投影并在 `DecisionView`（Slice 1 + Slice 2）与 `Process` 共同展示；
2. **方法身份 + 未就绪可试算** → 主投影补 `simulation.method`、`not_ready` 下保持 `STUDIO_LABS` 与已有依据（Slice 1 + Slice 2）；
3. **证据与研究可信度** → 投影读 `research/plan.json` 摘要并在客户端保留 `source.readiness`（Slice 1 + Slice 2）；
4. **包漂移 / `status` / 发布终态** → 投影补 `pack_compat`、`run.status`、`run.revision`、`observed_at` 与 `publish` 态（Slice 1 + Slice 2）；
5. **Typed tools 原生工具卡** → 在 `tool-views.tsx` 注册 `bizsim_calc` / `bizsim_state` / `bizsim_check` 同构工具卡（Slice 3）。

## 4. 只读源码验证命令

```sh
rg -n "research" packages/bizsim-pack/src/cockpit
rg -n "source_digest" packages/bizsim-pack/src/client
rg -n "bizsim_calc|bizsim_state|bizsim_check" packages/bizsim-pack/src/client
```
