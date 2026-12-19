---
status: 调查中
opened: 2026-12-20
severity: P1
source: contract
fix: none
family: none
---

# BUG-820: `src/index.ts` 守卫注册顺序遮蔽重试熔断器

## 症状

连续策略拒绝后应触发熔断错误码而非无限返回角色拒绝。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

角色守卫注册在熔断守卫之前，每次拒绝均短路返回 `BIZSIM_TOOL_ROLE_DENIED`，熔断器连续 4 次未能生效。

定位：[index.ts](../../packages/bizsim-pack/src/index.ts#L353)（`installRetryCircuitBreakerGuard`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C2` — 多 Agent / 只读隔离与守卫顺序。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-11 [P1] guards=3 codes=["BIZSIM_TOOL_ROLE_DENIED","BIZSIM_TOOL_ROLE_DENIED","BIZSIM_TOOL_ROLE_DENIED","BIZSIM_TOOL_ROLE_DENIED"]`。
```

## 本该红的检查

- 现有 `role-guard` / `checkpointAskDecision` / retry-breaker 套件没有覆盖这个路径（`ownedVerdicts` 执行前登记、只读会话委托、选项文案或守卫注册顺序）；缺负控红测。
- 修就绪时须先在建议泳道（`tests/hitl/egress.spec.ts / tests/lib/host`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: solo
- 共同契约: 候选簇 C2（多 Agent / 只读隔离与守卫顺序）；修就绪时再按同一契约确认 cluster / solo。
- 同组: none
- 不并组: none

## 修好判据

- 用 `## 复现` 的最小输入复跑，旧实现的错误结果不再出现（改为拒绝、结构化错误、有界结果或正确投影）。
- 在建议泳道新增永久回归：旧实现先红、修复后绿；合法输入与相邻路径的既有行为保持绿色。

## 红绿证据

尚未修复（状态 `调查中`）；`修就绪` / `已落修` 时补先红、后绿、变异与 reverse diff。

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[index.ts](../../packages/bizsim-pack/src/index.ts#L353)（`installRetryCircuitBreakerGuard`）
- 建议修复泳道：`tests/hitl/egress.spec.ts / tests/lib/host`（待修时落盘）。
