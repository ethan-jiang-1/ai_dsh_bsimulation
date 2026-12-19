---
status: 调查中
opened: 2026-12-20
severity: P1
source: contract
fix: none
family: none
---

# BUG-853: `doctor` 仅对 home 内工作区发警告且对 `~/.dsh` 放行无告警；`setup` 失败后残留 home 与 profile 目录（限定项）

## 症状

隔离纪律下不应静默将 `~/.dsh` 判为合法无告警工作区；`setup` 失败前不应提前创建并遗留 `DSH_HOME` / `profiles/bizsim`。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

`doctor` 仅对照当前 `--home` 参数检查 `inside(home, workspace)`（且仅为 `WARN`），对真实 `~/.dsh` 输出 `PASS workspace` 与 `PASS run-set` 零告警；`setup` 未验证包可用性前即创建目录，退出码 2 后残留目录。（限定：stub pack 的 lead 预设下缺少 `SKILL.md`，`doctor` 总退出码为 1，故本脚本打印 `[DROPPED]`；但 `stdout` 与 `setup=2 leftoverHome=true leftoverProfile=true` 均已逐字实证。）

定位：[commands/doctor.ts](../../packages/bizsim-pack/scripts/bsim/commands/doctor.ts#L465) · [commands/setup.ts](../../packages/bizsim-pack/scripts/bsim/commands/setup.ts)

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C9` — CLI、Profile YAML、迁移与轨迹诊断。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`badOut`: `WARN workspace-in-home: .../isohome/bad-ws is inside the DSH home`；`globOut`: `PASS workspace: .../userhome/.dsh` / `PASS run-set: .../userhome/.dsh/runs`（无告警）；`setup=2 leftoverHome=true leftoverProfile=true`。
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
- 建议迭代入口：[commands/doctor.ts](../../packages/bizsim-pack/scripts/bsim/commands/doctor.ts#L465) · [commands/setup.ts](../../packages/bizsim-pack/scripts/bsim/commands/setup.ts)
- 建议修复泳道：`tests/cli / tests/lib/evidence`（待修时落盘）。
