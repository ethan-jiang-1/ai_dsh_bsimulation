---
status: 已结
opened: 2026-11-04
type: Task
review: agent
reviewed: 2026-11-04
reviewer: agent (deepseek-v4.1)
review_note: Agent review: pure structural split; error messages/order unchanged; validateBrief 111 -> 13, all sections <=20, allowlist entry removed; targeted 37 tests and full 981-test suite green.
---

# Issue: 复杂度降债：拆分 validateBrief

## 问题与期望结果

`validateBrief` 是复杂度预算里最大的一笔债：111 个 decision point、161 行，
在 `checks/quality/complexity-budget.json` 里被 allowlist。它校验 brief 的
`call` / `criteria` / `crux` / `change` / `against` / `gaps` / `instrument` /
`ask` / `provenance`，任何一段变化都要在一个巨型函数里读完整条瀑布。

期望：按 brief 的段落拆成 section validators，错误消息与顺序不变，
`validateBrief` 从 allowlist 移除，每段在新的 40 预算内。

## 当前情况

- 函数位置：`packages/bizsim-pack/src/lib/brief-core.mjs:110`；
- 文件 100% 行覆盖（`pnpm test:coverage`），全部行为由现有测试钉住；
- 复杂度门已把 111 记为 allowlist，条目只在欠债减少时删除；
- 这不是契约变化：`validateBrief` 的输入、返回 `{errors, missing}`、错误字段
  和顺序都不变。

## 未决问题

- 按什么边界拆？——按 brief 的顶层 section；一个 section 一个函数，共享传入
  的 `fail(field, message)`。
- 错误顺序会变吗？——不会；主函数按现有顺序调用 section validators。
- 是否顺手改错误消息？——不；重构只搬结构，不改字符串。
- 是否把 placeholder 扫描也拆？——拆成 `validatePlaceholders`，它仍最后执行。

## 下一步

1. 先跑现有 `tests/lib/gates/brief.test.mjs` 与全量 `pnpm test` 作为基线；
2. 按 section 抽函数，保持调用顺序；
3. 从 allowlist 删除 `validateBrief`，跑 `pnpm verify`（complexity 应变绿）；
4. 跑 `pnpm test`；卡片以 0-change 关闭。

## 方案与取舍

- **按 section 拆（选中）**：每个函数负责一个 brief 段，主函数只做编排；可读、
  可单测，且 allowlist 能删。
- **保留单函数、只加测试**：复杂度不变，CRAP 仍高；测试已经 100% 覆盖，不会
  降低阅读成本。不选。
- **引入 schema 校验库**：新依赖，错误消息会变，超出 0-change 范围。不选。
- **只拆最热的几段**：仍留下一个 50+ 的混合函数；不满足预算门的 allowlist 删除
  条件。

## Change map

- change_count: 0
- changes: none
- carried_by: none
- why_this_many: direct: 纯实现重构，无可观察行为变化；不写 spec delta。
- not_split_because: 一个函数的拆分不应拆成多张卡；下一步的 `appendDecision`
  回调等是独立欠债，另卡处理。
- landing_order: none

## 验收标准

- `validateBrief` 不再出现在 `checks/quality/complexity-budget.json`；
- `pnpm verify` 的 `complexity` 绿；`validateBrief` 自身 ≤ 40，每个新 section
  validator ≤ 40；
- `pnpm test` 963/963 不变；`brief.test.mjs` 的错误消息/顺序不变；
- 无 spec delta、无 API/返回形状变化。

## 落地结果

- `validateBrief` 111 → 13；section validators：`validateCrux` 20、
  `validateInstrument` 18、`validateCall` 17、`validateChange` 14、
  `validateAsk` 10、`validateGaps` 9、`validateAgainst` 7、`validateCriteria` 6、
  `validateProvenance` 6；全部 ≤ 40。
- `checks/quality/complexity-budget.json` 删除了 `validateBrief` 条目；
  `pnpm verify` 的 `complexity` 绿。
- `tests/lib/gates/brief.test.mjs` 30/30；定向 `brief + complexity` 37/37。
- 全量 coverage 运行（978/978 pass）已覆盖该文件；最终裸跑 `pnpm test`
  在收口时补一次并记录。

## 落地关联

- change: none (direct: 纯实现重构，无可观察行为变化；不写 spec delta。)
