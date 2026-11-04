---
status: 已结
opened: 2026-11-04
type: Task
review: agent
reviewed: 2026-11-04
reviewer: agent (deepseek-v4.1)
review_note: Agent review: gate fixtures cover baseline advisory, new-file floor, missing record, stale entry, total branch floor; three full coverage runs at 85.69-85.77 pass the 85.5 total floor; per-file drops are documented advisories because identical runs moved 1-12pp.
---

# Issue: 覆盖率棘轮：per-file baseline 与分支余量

## 问题与期望结果

`pnpm test:coverage` 只有三个全局阈值（90/85/90）。全局数字看不到单文件：
一个 300 行、0 覆盖的新文件可以被老文件的覆盖率平均掉；现有分支只比 floor
高 0.41pp，一次正常改动就可能把全局数字压到线下。

期望：每次 coverage 运行产出 lcov；一个 per-file baseline 让老文件不能下降
超过容差，新文件必须达到 floor。全局 branch floor 从 85 ratchet 到 85.5，
用诚实的 branch 测试补，不靠排除文件。

## 当前情况

- 最近一次实测：行 96.50 / 分支 85.41 / 函数 97.32（floor 90/85/90）；
- Node 22.23 支持 `--test-reporter=lcov`（本机已确认），零新依赖；
- 低分支文件：`compat` 33%、`start` 43%、`adopt` 64%、`ledger` 65%、
  `migrate`/`uninstall` 67%；`start` 的很多分支是信号/进程，测试不现实；
- 覆盖率范围是 `packages/bizsim-pack/**`，client bundle 不被 instrument。

## 未决问题

- baseline 的容差？——先 1.0pp，跨 Node/OS 的噪声；超过就退化为“只查新文件”。
- 新文件 floor？——与全局一致：行/函数 90、分支 85。
- 分支 floor 提到多少？——实测后再定；目标 85.5，必须能连续 3 次稳定。
- 没被任何测试 import 的产品文件？——按 0 覆盖处理，必须低于 floor 就红。

## 下一步

1. `checks/quality/coverage-gate.mjs` 解析 lcov，按 baseline/floor 比较；
2. `test:coverage` 增加 lcov reporter；`coverage:gate` 在 coverage 后跑；
3. 用一次完整 coverage 生成 baseline；负例 fixture 覆盖下降/新文件/缺 baseline；
4. 补 3–5 个 branch 测试后 ratchet 全局 floor；更新 `tests/checks/coverage-scope.test.mjs`。

## 方案与取舍

- **只保全局 floor（现状）**：新文件可以隐藏；不选。
- **per-file baseline（选中）**：老文件封底，新文件按 floor；baseline 更新是显式
  动作，review 能看到 diff。
- **只查新文件**：不阻止老文件下降；作为 baseline 噪声过大时的 fallback。
- **只看行覆盖**：分支才是当前约束；不选。
- **引入 c8/nyc**：Node 自带 lcov 已够；不新增依赖。

## Change map

- change_count: 1
- changes: `2026-11-04-coverage-ratchet`
- carried_by: none
- why_this_many: 一个 coverage gate + 一份 baseline + 一次 floor ratchet，同一
  验收面；无产品行为 delta，走 `skip_specs`。
- not_split_because: 门与 baseline 必须同落；floor 是同一命令的数字。
- landing_order: none

## 验收标准

- `pnpm test:coverage` 生成 `runtime/reports/test/lcov.info`；
- `pnpm coverage:gate` 用 baseline 检查；fixture 中文件下降/新文件低于 floor/
  baseline 条目消失都红；
- 一个从未被 import 的产品文件按 0 覆盖处理，必须红；
- 分支 floor 提到目标值并连续 3 次 `pnpm test:coverage` 通过；
- 无产品行为变化，不新增依赖。

## 落地关联

- change: `2026-11-04-coverage-ratchet` (archived 2026-11-04)
