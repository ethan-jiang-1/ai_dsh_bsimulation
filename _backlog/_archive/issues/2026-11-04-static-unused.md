---
status: 已结
opened: 2026-11-04
type: Task
review: agent
reviewed: 2026-11-04
reviewer: agent (deepseek-v4.1)
review_note: Agent review: flags ride existing tsc; negative fixture TS6133; real product 0 unused; test 986/986, verify 17 gates.
---

# Issue: static-shapes 挡住 unused locals/params

## 问题与期望结果

`static-shapes` 已经跑 `tsc --allowJs --checkJs`，但没有开 `--noUnusedLocals`
/`--noUnusedParameters`；这次扫描抓到 8 个未使用局部/导入，清完后复扫为 0。
期望：把这两个 flag 加进同一个 gate，防止死名字回潮；不新增 gate。

## 当前情况

- `checkStaticShapes` 的 args 有 `--noImplicitAny false`，没有 unused flags；
- 产品当前 0 条 unused；
- 现有 fixture 用 `bad.mjs`/`clean.mjs`，可加一个 `const unused` 负例；
- 这是 gate 规则，不是产品行为。

## 未决问题

- `--noUnusedParameters` 会不会误伤 hook/callback 参数？——当前 0 条；先开，
  若未来有意的未用参数，用 `_` 前缀显式表达。
- 是否同时开 `--noUnusedLocals`？——是，两个一起；它们同属“死名字”。

## 下一步

1. args 加两个 flag；
2. 加一个 unused 负例；
3. 更新 checks README；D110 记录；全量 verify/test。

## 方案与取舍

- **加在同一 gate（选中）**：零新文件、零新 gate；死名字和 shape 同一次 tsc。
- **新开 gate**：多一个 gate/测试/报告行；不选。
- **只靠 periodic 扫描**：不进门禁就会回潮；不选。

## Change map

- change_count: 1
- changes: `2026-11-04-static-unused`
- carried_by: none
- why_this_many: 一个 flag + 一个负例 + 一份文档，同一规则。
- not_split_because: 只加 flag 不测会静默；只测不加不生效。
- landing_order: none

## 验收标准

- `checkStaticShapes` 能报 TS6133/TS6196；
- 真实产品仍 0 条 unused；负例红、clean 绿；
- `pnpm verify`/`test` 绿；无产品行为变化。

## 落地关联

- change: `2026-11-04-static-unused` (archived 2026-11-04)
