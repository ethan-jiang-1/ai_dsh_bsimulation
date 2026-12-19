---
status: 调查中
opened: 2026-12-20
severity: P1
source: contract
fix: none
family: none
---

# BUG-856: `v8` 门禁列表不一致、`migrate` 洗白剥离 schema 的 `v99` 并清空 H0 问题、`adopt` 接收 `.archive`、`start` 未捕获 spawn `'error'`（限定项）

## 症状

兼容表与导航必须一致；迁移不得洗白未知未来版本或丢失原有问题；`adopt` 不得将 `.archive` 纳入活跃运行集；缺失二进制启动应优雅报错。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

`v8Actual` 缺 `brief` 而 `v8Nav` 含 `brief`；`migrate` 以 exit 0 把 `v99` 转为通过 `pack`/`rec` 检查并抹除 `RUN.md` 问题；`adopt` 将 `.archive` 拷入 `<ws>/runs/.archive` 返回 exit 0；`start --dsh /nonexistent` 触发 Node 未捕获 `'error'` 事件崩溃。（限定：`acceptLaundered=false`，说明后续 `acceptPackForRun` 拦截了洗白后的包，未计为漏放。）

定位：[commands/migrate.ts](../../packages/bizsim-pack/scripts/bsim/commands/migrate.ts) · [commands/adopt.ts](../../packages/bizsim-pack/scripts/bsim/commands/adopt.ts) · [commands/start.ts](../../packages/bizsim-pack/scripts/bsim/commands/start.ts#L117)

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C9` — CLI、Profile YAML、迁移与轨迹诊断。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-48 [P1] v8Actual=["authorize","structure","assessment","scenario"] v8Nav=["authorize","structure","brief","assessment","scenario"] pack=false->true rec=false->true acceptLaundered=false mig=0 qWiped=true adoptDotArchive=0/true start=1:node:events:505 throw er; // Unhandled 'error' event`。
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
- 建议迭代入口：[commands/migrate.ts](../../packages/bizsim-pack/scripts/bsim/commands/migrate.ts) · [commands/adopt.ts](../../packages/bizsim-pack/scripts/bsim/commands/adopt.ts) · [commands/start.ts](../../packages/bizsim-pack/scripts/bsim/commands/start.ts#L117)
- 建议修复泳道：`tests/cli / tests/lib/evidence`（待修时落盘）。
