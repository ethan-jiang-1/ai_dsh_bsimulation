# Issue: Cockpit tab discovery and reviewed HITL

> 立卡: 2026-10-23 | 状态: 已结 | 类型: Bug | 毕业门: 已过 | 可关闭: 否

## 问题与期望结果

The cockpit client bundle is in the Web boot graph, but the tab type did not
appear on the right-sidebar Start page, so a user could not open it from the UI.
Separately, a reviewed run with no H1 `review_route` showed
`candidate_disposition` as the pending HITL, skipping the review route.

Expected: the Start page lists **BizSim Cockpit**, picking it opens the tab; the
projection reports `review_route` until that decision is recorded, then
`candidate_disposition`.

## 当前情况

Found while running the live dev Web profile. The type registered in
`ctx.sidebarRightTabs` but had no `guide` entry; the Start page only showed
workspace files and terminal. The reviewed projection always returned
`candidate_disposition`.

## 决议

Add one `guide` entry to the tab definition (`BizSim Cockpit`) and make the
projection return `review_route` before `candidate_disposition`. One small
`cockpit` change; no state change.

## 验收标准

- Start page shows `BizSim Cockpit`; picking it opens the tab.
- A reviewed run without `review_route` reports `review_route`; after recording
  it, the projection reports `candidate_disposition`.
- `pnpm verify`, `pnpm test`, `pnpm openspec:check` green.

## Change map

- change_count: 1
- changes: 2026-10-23-cockpit-tab-discovery
- why_this_many: one discoverability/HITL fix in the cockpit capability
- not_split_because: both symptoms are the same observed cockpit acceptance gap
- landing_order: 1/1

## 落地关联

- change: `2026-10-23-cockpit-tab-discovery` (archived 2026-10-23)
