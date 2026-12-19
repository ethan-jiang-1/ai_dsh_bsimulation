---
status: 调查中
opened: 2026-12-20
severity: P1
source: contract
fix: none
family: none
---

# BUG-836: `createCase` 失败残留 `.gitignore`、默认工作区子目录漏判、`/bizsim/cases` 因单目录 EACCES 中断及绝对路径泄漏

## 症状

失败创建不得留脏文件；批量枚举不得被单个无权限工作区拖垮；响应错误不得泄漏宿主机绝对路径。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

`createCase` 先写 `runs/.gitignore` 再校验问题标题，失败后残留文件；`isDshDefaultWorkspace` 对默认工作区子目录返回 `false`；`/bizsim/cases` 遇单个 `0o000` 工作区整批返回 400 `EACCES`；`buildProjection` 错误数组泄漏完整 `runDir` 绝对路径；相对路径 `?run=runs` 误将 `workspace` 报为 `"."`。

定位：[new-case.ts](../../packages/bizsim-pack/src/cockpit/new-case.ts#L51)（`createCase`）· [default-workspace.ts](../../packages/bizsim-pack/src/host/default-workspace.ts#L115)（`isDshDefaultWorkspace`）· [cockpit/routes.ts](../../packages/bizsim-pack/src/cockpit/routes.ts#L829) · [projection.ts](../../packages/bizsim-pack/src/cockpit/projection.ts#L674)

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C5` — Cockpit 路由校验、会话接管与投影一致性。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-28 [P1] createErr=true leakedGitignore=true defaultSub=false batch=400:{"error":"EACCES: permission denied, scandir '... leakedAbs=true relRunSet=404:{"error":"this workspace is a run set, not a project directory","code":"run-set-as-workspace","workspace":"."}`。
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
- 建议迭代入口：[new-case.ts](../../packages/bizsim-pack/src/cockpit/new-case.ts#L51)（`createCase`）· [default-workspace.ts](../../packages/bizsim-pack/src/host/default-workspace.ts#L115)（`isDshDefaultWorkspace`）· [cockpit/routes.ts](../../packages/bizsim-pack/src/cockpit/routes.ts#L829) · [projection.ts](../../packages/bizsim-pack/src/cockpit/projection.ts#L674)
- 建议修复泳道：`tests/lib/cockpit/routes-adversarial.spec.ts / tests/lib/cockpit/consistency-oracle.spec.ts`（待修时落盘）。
