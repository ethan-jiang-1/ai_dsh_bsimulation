---
status: 已结
opened: 2026-11-17
type: Task
review: agent
reviewed: 2026-11-17
reviewer: subagent:dfed14de-dd10-42aa-9ba7-9f06234b4bf8
review_note: AC1: tests/checks/gates/surface.test.mjs :: a frozen path that never existed is an example, not a retired claim; AC2: tests/checks/gates/surface.test.mjs :: a frozen path that never existed is an example, not a retired claim (second half tracked-then-deleted); AC3: node --test tests/checks/gates/surface.test.mjs (no-.git fixtures keep their coverage errors); AC4: tests/checks/gates/surface.test.mjs :: a shallow checkout keeps the retired-path claim; independent review PASS WITH FINDINGS (shallow fail-open, AC2 coordinate, premature task tick) — all fixed in 7e224e9; verify:fast and the checks lane PASS; worktree sighting: a synthetic checks path is accepted
---

# Issue: a synthetic face-root path in a frozen card has no declared out-of-scope channel

## 问题与期望结果

`surface` 的 redirect ledger 把冻结层里**任何**反引号 face-root 路径当作"retired path
claim"：`checks/`、`probes/`、`tools/`、`dev/` 下不存在的 token 必须有 redirect 行，否则
`frozen X names retired <path>, which no row covers`。这条规则对真实搬动是对的，但对
**卡片/记录里作为示例写的合成路径**（一个从未在树里存在过的探针目录）同样生效：
`OLDER_DRIFT` 是"早年真实退役、本 ledger 不负责"的清单，不是"这句话不是路径断言"的通道。

本次触发：`BUG-098` 的卡在 `## 症状` 里用反引号写了一个合成的 probe 目录作为复现输入；
卡归档后 freeze 扫描立刻红，只能改卡（重写冻结层）或往 `OLDER_DRIFT` 塞一个从未存在过的路径。

期望：冻结层里的"示例"与"退役路径声明"有一个可机械判定的区分；归档一张引用合成路径的
记录不需要改写历史，也不需要为从未存在过的路径补一行 redirect。

## 当前情况

- 规则与实现：`docs/surface-redirects.md` 的 "Coverage is judged against the disk" +
  `checks/gates/surface.mjs` 的 `ledgerUseErrors` / `frozenTokens` / `OLDER_DRIFT`。
- 现场：`_backlog/_archive/bugs/BUG-098-docs-links-directory-only-glob.md` 的示例路径已
  改写为占位符（归档时披露），gate 恢复绿。
- 同类风险：任何归档卡/change 用反引号引用"探测出来的、从未存在的 face-root 路径"
  （空扫描探针、glob 探针、错误目标示例）都会再次触发。

## 未决问题

已收敛到下面"方案与取舍"的 (a)，其余作为记录。

## 下一步

变更 `frozen-example-scope`：把 coverage 的判据从"磁盘上不存在"改成"曾经在树里存在"，
用 git 历史做机械判定；没有 `.git` 的树保持现状（fixture 与脱机副本行为不变）。

## 方案与取舍

**(a) 采用 —— 退役路径声明 = 曾经存在的路径。** frozen token 不存在、无 redirect 行、
不在 `OLDER_DRIFT` 时，用 `git log --all -- <token>` 判断它是否**曾经**被跟踪：从未存在
的路径是示例，跳过；曾经存在、现在不在的才要求 redirect 行。理由：ledger 的语义就是
"where a retired path went"，一个从未存在的路径没有"went"；git 历史是这个事实的唯一机械
来源。没有 `.git` 时保持现状（无法判定就不放宽），fixture 的行为不变。

**(b) 不采用 —— 往 `OLDER_DRIFT` 塞合成路径。** 那是"早年真实退役"的清单，塞一个从未
存在的路径会让清单语义变成杂物；而且每出现一个新示例就要改门禁输入。

**(c) 不采用 —— 冻结层只读 prose、跳过 fenced block。** 本次触发的 token 就在 prose 里；
按代码块跳过既解决不了它，又会放过真实命令里的死路径。

**(d) 保留为书写约定 —— 合成路径写占位符（`<...>`）。** 它让 token 根本不成形，但
"人写对了才安全"不是门禁；本变更让它成为可选写法而不是唯一出路。

**边界：** 真实搬动仍必须有行；`RETIRED_PREFIXES` 双向一致、`from` 不存在、`to` 存在与
identity 规则都不变；`OLDER_DRIFT` 继续覆盖"本 ledger 不负责"的早年真实路径。

## 验收标准

- AC1: 冻结记录里一个从未存在的 face-root 路径不再要求 redirect 行（示例），门禁绿。
  coordinate: `tests/checks/gates/surface.test.mjs` :: `a frozen path that never existed is an example, not a retired claim`
- AC2: 一个曾经被跟踪、后来被删掉的路径仍然要求 redirect 行，门禁红（同一用例的第二段）。
  coordinate: `tests/checks/gates/surface.test.mjs` :: `a frozen path that never existed is an example, not a retired claim`（第二段 tracked-then-deleted）
- AC4: 浅克隆/历史被改写的检出不得把真实退役路径当成示例（CI 常用 shallow clone）。
  coordinate: `tests/checks/gates/surface.test.mjs` :: `a shallow checkout keeps the retired-path claim`
- AC3: 没有 `.git` 的树（fixture/脱机副本）保持现状：不存在且未覆盖的 token 仍然红。
  coordinate: `tests/checks/gates/surface.test.mjs` :: `a retired prefix with no ledger row at all is caught`（保持绿）

## Change map
- change_count: 1
- changes: frozen-example-scope
- why_this_many: one rule in one owner (the frozen-token coverage predicate in `surface`); one landing.
- not_split_because: the history test, the no-history fallback, and the error text are one predicate.
- landing_order: not applicable (one change).

## 落地关联

- change: `frozen-example-scope` (archived 2026-11-17)
