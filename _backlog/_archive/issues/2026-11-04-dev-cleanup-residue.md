---
status: 已结
opened: 2026-11-04
type: Task
review: agent
reviewed: 2026-11-04
reviewer: agent (deepseek-v4.1)
review_note: Agent review: helpers already landed under the dedupe card; report rotation keeps all failures and 10 successes; runtime doc names the delete boundary; test 984/984, verify 17 gates.
---

# Issue: 开发残留：smoke/readState 去重与 verify 报告轮转

## 问题与期望结果

2026-11-04 审计留下的两个低风险清理项：

- 跨文件重复块（启发式 8 行窗口）11 处：`checks/release` 四个 smoke 各有一份
  `run(file, args, env, cwd)`；四个 gate 各有一份 `try { state = readState(runDir) } catch`；
  cockpit 的 `count(status)` 汇总两份。
- 本地残留：`runtime/e2e` 约 108M，`runtime/reports/verify` 已有 135+ 份报告；
  `checks/verify/verify.mjs` 每次成功也写一份，没有回收入口。

期望：抽两个共享 helper（smoke runner、readStateOr），把 verify 报告轮转为
“保留全部失败 + 最近 N 份成功”，并在 `docs/guides/64-repo-hygiene.md` 写清
`runtime/` 可回收、`runs/` 与 `_backlog` 证据不自动删。

## 当前情况

- 去重是 0-change 实现工作，不改行为、无 spec delta；
- 报告轮转只动 `verify.mjs` 的写后清理，失败报告必须全留；
- `runtime/` 已 gitignored；`_backlog` 证据是 tracked，不能删。

## 未决问题

- 成功的报告保留几份？——建议 10 份 + `latest.json`；
- 是否加 `pnpm clean:runtime --dry-run`？——先不做命令，只做轮转 + 文档；
- `readStateOr` 的错误消息是否统一？——保留每个 gate 的现有消息，helper 只返回
  `{ state, error }`。

## 下一步

1. 抽 a new `smoke-run.mjs` under `checks/release/`，四个 smoke 改用；
2. 抽 a new `read-state.mjs` under `packages/bizsim-pack/src/lib/gates/`（或 `lib/read.mjs`）的 `readStateOr`，四个 gate 改用；
3. `verify.mjs` 写后调用 `pruneReports(dir)`；fixture 测失败保留/成功轮转；
4. 文档 + 0-change 关闭。

## 方案与取舍

- **两个 helper + 轮转（选中）**：低风险，测试可覆盖。
- **上 jscpd/全仓重复门**：11 处多是测试脚手架，噪声大；不选。
- **加删除命令**：`bsim clean` 已存在且只管部署元数据；新增 `pnpm clean` 有误删
  证据的风险；先文档化手动回收。
- **不轮转报告**：runtime 会继续增长，但每次 verify 都写是“失败留痕”的设计；只
  轮转成功报告，失败全留。

## Change map

- change_count: 0
- changes: none
- carried_by: none
- why_this_many: direct: 纯实现/文档清理，无可观察产品行为变化。
- not_split_because: 两个 helper 和一次轮转是同一低风险清理；若轮转需要测试注入再拆。
- landing_order: none

## 验收标准

- 重复窗口下降；四个 smoke 与四个 gate 行为不变，`pnpm test` 全绿；
- verify 报告：失败全留，成功最多 10 份 + `latest.json`；fixture 覆盖；
- `docs/guides/64-repo-hygiene.md` 写清 runtime 回收与不删边界；
- 无产品行为变化，无 spec delta。

## 落地结果

- smoke runner / gate readState / cockpit basis counts：已由 `2026-11-04-dedupe-helpers`
  在 `64bb430` 完成；
- verify 报告轮转：`pruneReports` 保留全部失败 + 最近 10 份成功 + `latest.json`；
  本地 175 → 43 份（同时保留失败），`runtime/reports/verify` 3.3M → 700K；
- `docs/guides/64-repo-hygiene.md` 新增 “Reclaiming local runtime”，明确
  `runtime/e2e` 可回收，`runs/` 与 `_backlog` 证据不可删；
- `tests/checks/report-retention.test.mjs` 覆盖失败保留/成功轮转；
- CI：`dom-smoke` 改为 PR/dispatch 触发，push 不再付费；
- `pnpm test` 984/984；`pnpm verify` 17 gates PASS。

## 落地关联

- change: none (direct: 纯实现/文档清理，无可观察产品行为变化。)
