---
status: 已结
opened: 2026-11-03
type: Task
review: agent
reviewed: 2026-11-03
reviewer: agent
review_note: 0-change 直接重构：md.mjs 拆出 lib/read.mjs（16 消费者改导入）、isRecord/stableStringify 合入 lib/value.mjs、iterationNumber 归 decisions.mjs、sessionIdOf 归 session-link.mjs；verify 15 gates + test 942 绿
---

# Issue: 收口 `md.mjs` 枢纽与残留重复实现

## 问题与期望结果

`lib/md.mjs` 名义是 markdown helpers，实际是 fs/string 包装的枢纽：16 个 importer 里 3 个只要
`exists`/`read`，其余 13 个两个都要——**导入一个 markdown 模块来问"这个文件在不在"**。
另有 3 组残留重复实现，其中 `iterationNumber` 让 `iter-<n>` 的命名契约有两个 owner。

期望：模块名与职责一致；同一判据只有一份实现。

## 当前情况

- 三组重复见下表；大函数级别的重复已收敛（264 个 >300 字符函数体，Jaccard >0.86 的对数为 0）。
- 47 条 `../../../src/lib/*.mjs` 深层 import 来自 15 个 `commands/*` 文件。

| 组 | 位置 A | 位置 B |
|---|---|---|
| `isRecord` | `src/hitl/answers.mjs` | `src/lib/gates/basis.mjs` |
| `iterationNumber` | `src/lib/decisions.mjs` | `src/lib/gates/pev.mjs` |
| `stableStringify` | `src/lib/brief-core.mjs` | `src/lib/pack-id.mjs` |
| `sessionIdOf` | `src/host/receipts.mjs` | `src/host/session-link.mjs`（扫描时新发现） |

## 方案与取舍

- **把 fs 包装留在 `md.mjs`**：不动最省，但名字继续撒谎，且每次改 `exists()` 仍是一次 16 消费者编辑。
- **新建 `lib/read.mjs`**（选定）：两个函数、一个职责，13 个文件各多一行 import，换回名字诚实。
- **给 47 条深层 import 加 `imports` alias**：能治根，但要动 `package.json` 的 `imports` 字段与 47 行，
  且发布形态随之改变；本轮不动，理由记在下面"未做"。
- **`isRecord`/`stableStringify` 合到 `lib/value.mjs`**（选定）：两者都是值/序列化谓词，一个模块两个函数，
  名字与内容一致。

## Change map

- change_count: 0
- changes: none
- carried_by: none
- why_this_many: direct: 纯重构，没有可观察行为改变，不产生 delta；由 942 项测试守住
- not_split_because: 四组重复与一次模块拆分同属一个判据"同一事实一份实现"，拆开只会让改动更碎
- landing_order: none

## 验收标准

- `md.mjs` 不再导出 `exists`/`read`；`lib/read.mjs` 是唯一来源；
- 四组重复各一份实现，重复扫描为 0（`cockpit/routes.mjs` 的 `runFrom`/`projectionRoute` 是扫描器
  的假阳性，两函数体不同）；
- `pnpm verify` 15 gates PASS、`pnpm test` 全绿；
- `src/README` 与 `tests/lib/README` 的映射仍与盘上一致（由既有守卫检查）。

## 未做（记录理由）

- 47 条深层 import 未收口：加 `package.json` 的 `imports` alias 会改变发布的解析形态，属于
  distribution 面，值得单独一张卡而不是夹在重构里。

## 落地关联

- change: none (pure refactor: module split plus four duplicate pairs; no observable behavior changed)
