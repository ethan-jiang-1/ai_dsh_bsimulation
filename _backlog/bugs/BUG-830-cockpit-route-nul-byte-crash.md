---
status: 调查中
opened: 2026-12-20
severity: P0
source: contract
fix: none
family: none
---

# BUG-830: Cockpit 路由未校验 `%00` / NUL 字节，导致未捕获 `ERR_INVALID_ARG_VALUE`

## 症状

HTTP 路由面对畸形路径应返回结构化 400 错误而非抛出未捕获异常。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

`/bizsim/projection`、`/bizsim/final` 与 `POST /bizsim/case/accept-pack` 在路径进入 Node `fs`/`path` 前未拒绝 NUL 字节，直接抛 `TypeError [ERR_INVALID_ARG_VALUE]`；`/bizsim/cases` 亦将原始 Node 报错文本直出给客户端。

定位：[cockpit/routes.ts](../../packages/bizsim-pack/src/cockpit/routes.ts#L829)（`registerCockpitRoutes`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C5` — Cockpit 路由校验、会话接管与投影一致性。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-21 [P0] errs={"proj":"THREW:ERR_INVALID_ARG_VALUE","final":"THREW:ERR_INVALID_ARG_VALUE","accept":"THREW:ERR_INVALID_ARG_VALUE"} casesBatch=400:{"error":"The argument 'path' must be a string, Uint8Array, or URL without null bytes. Received '/tmp/foo\\x00bar'","cod`。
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
- 建议迭代入口：[cockpit/routes.ts](../../packages/bizsim-pack/src/cockpit/routes.ts#L829)（`registerCockpitRoutes`）
- 建议修复泳道：`tests/lib/cockpit/routes-adversarial.spec.ts / tests/lib/cockpit/consistency-oracle.spec.ts`（待修时落盘）。
