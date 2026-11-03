---
status: 已结
opened: 2026-11-03
type: Task
review: agent
reviewed: 2026-11-03
reviewer: agent
review_note: 契约新增一条 requirement：closed run 冻结投影，trace 在 log 不可达时回落并标注时间与来源；log 可读时 live 胜出；trace gate 不变
---

# Issue: Decide what a run keeps when the DSH session log disappears

## 问题与期望结果

run 里只存 `state.json#session_id` 指针，执行证据（DSH session log）留在 home。home 被清、被换、
被重装之后，`bsim trace` 只能说 "session log not found"，派生 `TRACE.md` 反而成了唯一残留，
而且它是上一次生成的、看不出是什么时候的。

期望：一个**已交付**的 run，在 home 消失后仍能说清当时发生了什么、到什么程度，并且这个程度写清楚。

## 当前情况

- 审计实测：8 个已链接 session 的 run 全部解析不到 log（dev home 被清过一次）。
- `70-feedback-and-traces.md` 明确"不复制原始 session log"；`bsim publish` 在 log 不可达时退到 receipt-only。
- `TRACE.md` 已带生成时间，但仍"有 log 才有内容"。

## 方案与取舍

- **1 维持指针**：零成本，但"交付后还能追责"这条承诺做不到。
- **2 close 时固化派生摘要**（选定）：run 自包含、可审计；代价是一个新的派生文件与它的
  "这是记录、不是重读"的语义。
- **3 复制日志**：最完整，违背既有设计，且把 home 里的隐私内容搬进用户项目。

## Change map

- change_count: 1
- changes: session-trace-freeze
- carried_by: none
- why_this_many: 一条可观察行为（close 冻结、trace 回落），一个 capability（run-protocol）
- not_split_because: 冻结与回落是同一条承诺的两半，分开落地会出现"写了没人读"或"读了没人写"
- landing_order: session-trace-freeze

## 验收标准

- 一个决策条目（D 行）写明选了什么、放弃了什么；
- 若选 2：log 缺失时 `bsim trace` 输出冻结摘要并标注时间与来源；有 log 时行为不变；
- 一个测试覆盖"log 已消失但摘要还在"的路径。

## 落地关联

- change: `session-trace-freeze` (archived 2026-11-03)
