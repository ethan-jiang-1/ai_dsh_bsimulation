---
status: 调查中
opened: 2026-12-20
severity: P0
source: contract
fix: none
family: none
---

# BUG-831: `enterSession` 接管失败时仍不可逆改写 `state.json`（限定项）

## 症状

接管会话（takeover）若 `workingDirectory.set` 失败，应保持 `state.json` 的原 `session_id` 与 `revision` 不变。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

先落盘修改 `state.json` 后调用 `workingDirectory.set`，后者抛错时未回滚 `state.json`，导致 Case 成为 `session_id: null` 且 `revision` 自增的无主孤儿。（限定：符号链接绑定 `symBind=false` 与休眠查看者接管 `dormantErr` 均已正确拦截，已剔除。）

定位：[host/workspace.ts](../../packages/bizsim-pack/src/host/workspace.ts#L922)（`enterSession`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C5` — Cockpit 路由校验、会话接管与投影一致性。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`failTakeoverErr=true s2Owner=null s2Rev=1`（原为 `session-old`, `rev=0`）。
```

## 本该红的检查

- 现有 cockpit routes / projection 测试没有覆盖 NUL、失败回滚、EACCES 批量、syncStale / sync 投影、lineage 与 legacy 状态；投影一致性红测缺失。
- 修就绪时须先在建议泳道（`tests/lib/cockpit/routes-adversarial.spec.ts / tests/lib/cockpit/consistency-oracle.spec.ts`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: solo
- 共同契约: 候选簇 C5（Cockpit 路由校验、会话接管与投影一致性）；修就绪时再按同一契约确认 cluster / solo。
- 同组: none
- 不并组: none

## 修好判据

- 用 `## 复现` 的最小输入复跑，旧实现的错误结果不再出现（改为拒绝、结构化错误、有界结果或正确投影）。
- 在建议泳道新增永久回归：旧实现先红、修复后绿；合法输入与相邻路径的既有行为保持绿色。

## 红绿证据

尚未修复（状态 `调查中`）；`修就绪` / `已落修` 时补先红、后绿、变异与 reverse diff。

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[host/workspace.ts](../../packages/bizsim-pack/src/host/workspace.ts#L922)（`enterSession`）
- 建议修复泳道：`tests/lib/cockpit/routes-adversarial.spec.ts / tests/lib/cockpit/consistency-oracle.spec.ts`（待修时落盘）。
