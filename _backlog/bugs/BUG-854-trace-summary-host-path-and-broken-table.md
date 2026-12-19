---
status: 调查中
opened: 2026-12-20
severity: P1
source: contract
fix: none
family: none
---

# BUG-854: `traceSummaryDocument` 泄漏宿主机 `cwd`、`portableCaseText` 破坏 macOS `/private/tmp` 路径且 `TRACE.md` 输出无分隔行表格

## 症状

导出轨迹摘要不得携带宿主机绝对路径；`$DSH_HOME` 脱敏需前缀锚定；生成的 `TRACE.md` 表格需能被 `parseDocument` 识别。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

`session-summary.json` 保留原始 `cwd`；子串替换把 `/private/tmp/my-dsh-home/...` 错改成 `/private$DSH_HOME/...`；`.slice(-20)` 切掉表头与分隔行，致 `parseDocument` 解析到 0 张表格。

定位：[trace.ts](../../packages/bizsim-pack/src/lib/trace.ts#L713)（`traceSummaryDocument`）· [trace.ts](../../packages/bizsim-pack/src/lib/trace.ts#L357)（`traceRun`）· [paths.ts](../../packages/bizsim-pack/src/lib/paths.ts#L267)（`portableCaseText`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C9` — CLI、Profile YAML、迁移与轨迹诊断。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-46 [P1] rawCwdLeaked=true cwd=".../r146/ws" mangled="/private$DSH_HOME/sessions/g/s1/session.v4.jsonl" traceParsedTables=0`。
```

## 本该红的检查

- 现有 CLI / profile patch / trace / session diagnosis 测试没有覆盖该输入或失败路径；缺一条负控断言。
- 修就绪时须先在建议泳道（`tests/cli / tests/lib/evidence`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: solo
- 共同契约: 候选簇 C9（CLI、Profile YAML、迁移与轨迹诊断）；修就绪时再按同一契约确认 cluster / solo。
- 同组: none
- 不并组: none

## 修好判据

- 用 `## 复现` 的最小输入复跑，旧实现的错误结果不再出现（改为拒绝、结构化错误、有界结果或正确投影）。
- 在建议泳道新增永久回归：旧实现先红、修复后绿；合法输入与相邻路径的既有行为保持绿色。

## 红绿证据

尚未修复（状态 `调查中`）；`修就绪` / `已落修` 时补先红、后绿、变异与 reverse diff。

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[trace.ts](../../packages/bizsim-pack/src/lib/trace.ts#L713)（`traceSummaryDocument`）· [trace.ts](../../packages/bizsim-pack/src/lib/trace.ts#L357)（`traceRun`）· [paths.ts](../../packages/bizsim-pack/src/lib/paths.ts#L267)（`portableCaseText`）
- 建议修复泳道：`tests/cli / tests/lib/evidence`（待修时落盘）。
