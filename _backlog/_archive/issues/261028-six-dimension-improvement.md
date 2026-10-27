# Issue: 六维大扫除：入口、证据与测试结构

> 立卡: 2026-10-28 | 状态: 已结 | 类型: Task

## 问题与期望结果

六维审计发现了四类可观测问题：legacy case 的 page replay 假绿、probe 报告互相覆盖、
`brief` 与 markdown 解析的重复/单文件结构、以及入口文档/规格中会漂移的状态与数字。
清理工作已作为直接编辑落在 `e641bda`，但没有卡片和 change 记录，无法按现行流程复核
“改了什么、证据是什么、为什么不做合同拆分”。

期望：用一个 `skip_specs` 的 tooling/docs change 记录这次交付，关闭本卡；不改变产品
行为，不拆分 `run-protocol`，不新增浏览器测试依赖。

## 当前情况

- `e641bda` 已包含：page-replay surface 判定与 dated report、e2e prerequisite
  preflight、brief facade/core/readiness/render 拆分、md helper 去重、CLI 测试归一、
  src/tests/lib/run-protocol 地图守卫、D75 边界决定、文档腐化清理。
- 当前 `pnpm verify` 13 gates、`pnpm test` 583、coverage 95.35/81.21/95.59；
  v9 真实页面 replay 为 `surface: document`，legacy 按预期拒绝。
- 该交付没有 spec delta：产品行为未变；合同拆分已由 D75 明确不按行数做。

## 方案与取舍

- **一个 tooling/docs change**：`skip_specs: true`，只记录交付、验收、偏差和证据；
  不伪造行为 requirement，也不把 refactor 写成合同变更。
- **不拆 `run-protocol`**：capability 边界按 behavior/owner，不按 829 行；T-017 仍是
  observable trigger。
- **不引入 jsdom**：L1 保持真实浏览器 probe；缺 dist/dsh/chrome 在 spawn 前失败。
- **不重写实现**：change 记录已提交的 `e641bda`，tasks 以实际证据勾选。

## 验收标准

- 卡片在 `## Change map` 中命名本 change；change 以 `skip_specs` 通过
  `pnpm openspec:check`。
- `Delivery Record` 记录 `e641bda`、13 gates、583 tests、coverage、v9/legacy 页面结果。
- 归档后 `openspec/changes/archive/INDEX.md` 更新，卡片进入
  `_backlog/_archive/issues/`，`pnpm backlog:status` 不再显示 live card。
- 不改变 `bsim`/pack 的外部行为；`pnpm verify` 与 `pnpm test` 仍绿。

## Change map
- change_count: 1
- changes: `2026-10-28-six-dimension-improvement`
- why_this_many: 只有 tooling/docs 一个交付面；没有独立的 capability/contract 或 landing 边界。
- not_split_because: 全部产物共享同一份交付证据和同一组门禁；按文件拆会制造无验收意义的小 change。
- landing_order: `2026-10-28-six-dimension-improvement`

## 落地关联

- change: `2026-10-28-six-dimension-improvement` (archived 2026-10-28)
