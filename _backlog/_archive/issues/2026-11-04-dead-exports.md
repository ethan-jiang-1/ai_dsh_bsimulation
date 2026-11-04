---
status: 已结
opened: 2026-11-04
type: Task
review: agent
reviewed: 2026-11-04
reviewer: agent (deepseek-v4.1)
review_note: Agent review: grep showed no caller for defaultCasesRoot/hostTag; pevAttempts already internal. No behavior change; test 983/983 and verify 17 gates.
---

# Issue: 死导出：删掉 defaultCasesRoot/hostTag，收回 pevAttempts 的 export

## 问题与期望结果

审计发现三个无消费者的导出：

- `packages/bizsim-pack/scripts/bsim/env.mjs` `defaultCasesRoot`：全仓只有定义；
  doc 仍在描述已被 D67/D89/D90 删除的“默认 case root”，是陈旧设计残留；
- 同文件 `hostTag`：全仓只有定义；`checks/gates/pack.mjs` 里的 `hostTag` 是
  局部变量，不 import 它；
- `src/lib/decisions.mjs` `pevAttempts`：只有本文件内部调用；module-surface
  不 pin 它。

期望：删除两个死函数，把 `pevAttempts` 收回为模块私有。无行为变化。

## 当前情况

- `defaultCasesRoot` 用 `os.homedir()` 组 `~/BizSim/cases`，但产品已没有默认
  case root；
- `hostTag` 读 `vendor/MANIFEST.json`，该 manifest 已不是权威；
- `pevAttempts` 被 `candidateRouteExhausted` 内部调用；
- 删除后 `os` 仍被 `isGlobalHome` 使用；`packRoot`/`readJson` 仍被其他函数使用。

## 未决问题

- 是否保留 `defaultCasesRoot` 作为未来 API？——没有消费者，且语义与现行
  workspace 契约相反；不保留。
- `hostTag` 是否有诊断价值？——`checks/gates/pack.mjs` 自己推导 host tag；
  重复来源应删。
- `pevAttempts` 是否被外部脚本用？——全仓无引用；收回 export。

## 下一步

1. 删 `env.mjs` 两个函数和 doc；
2. `decisions.mjs` 去掉 `export`；
3. `pnpm test`/`verify` 全绿；
4. 0-change 关闭。

## 方案与取舍

- **删除/收回（选中）**：零行为变化；减少两个死 API 和一段陈旧 doc。
- **保留并标注 deprecated**：没有消费者，保留只增加导航成本；不选。
- **把 hostTag 移到 pack gate**：pack gate 已有自己的推导；不选。

## Change map

- change_count: 0
- changes: none
- carried_by: none
- why_this_many: direct: 纯死代码删除，无行为变化。
- not_split_because: 一个删除动作。
- landing_order: none

## 验收标准

- `defaultCasesRoot`/`hostTag` 在仓库中无定义/引用；
- `pevAttempts` 只在本文件内使用；
- `pnpm test`、`pnpm verify` 全绿；无产品行为/契约变化。

## 落地关联

- change: none (direct: 纯死代码删除，无行为变化。)
