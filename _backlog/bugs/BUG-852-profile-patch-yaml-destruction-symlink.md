---
status: 调查中
opened: 2026-12-20
severity: P1
source: contract
fix: none
family: none
---

# BUG-852: `profile-patch.ts` 破坏 YAML 结构/注释、漏删受注释旧行且 `writeProfilePatch` 跟随符号链接越界写入

## 症状

修改用户所有的 `cordis.patch.yml` 必须保序、保注释、精准移除目标行且不得穿透符号链接写入其他目录。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

删除目标行时误删裸 `-` 兄弟行并丢失注释；`uninstall --legacy-rows` 对带注释旧行移除数为 0；键序、YAML 双单引号 `''` 转义及嵌套 `config.disabled` 均误解析；`writeProfilePatch` 穿透符号链接写入模拟全局目录。

定位：[scripts/bsim/env.ts](../../packages/bizsim-pack/scripts/bsim/env.ts#L195)（`writeProfilePatch`）· [scripts/bsim/profile-patch.ts](../../packages/bizsim-pack/scripts/bsim/profile-patch.ts)

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C9` — CLI、Profile YAML、迁移与轨迹诊断。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-44 [P1] delBare="[]\n" unRem=0 commentKept=false keyOrder=false apos={"found":true,"id":"workspace-controller","documentsDirectory":"/Users/O","disabled":true,"unsupported":null} symEscaped=true`。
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
- 建议迭代入口：[scripts/bsim/env.ts](../../packages/bizsim-pack/scripts/bsim/env.ts#L195)（`writeProfilePatch`）· [scripts/bsim/profile-patch.ts](../../packages/bizsim-pack/scripts/bsim/profile-patch.ts)
- 建议修复泳道：`tests/cli / tests/lib/evidence`（待修时落盘）。
