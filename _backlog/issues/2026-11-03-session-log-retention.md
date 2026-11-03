---
status: 推敲中
opened: 2026-11-03
type: Task
---

# Issue: Decide what a run keeps when the DSH session log disappears

## 问题与期望结果

run 里只存 `state.json#session_id` 指针，执行证据（DSH session log）留在 home。
home 被清、被换、被重装之后，`bsim trace` 只能说 "session log not found"，派生
`TRACE.md` 反而成了唯一残留。期望：一个已经交付的 run，在 home 消失后仍能说清
"当时发生了什么"到什么程度，并把这个程度写清楚。

## 当前情况

- 审计实测：本仓 8 个已链接 session 的 run，全部解析不到 log（dev home 被清过一次）。
- [70-feedback-and-traces.md](../../docs/design/70-feedback-and-traces.md) 明确"不复制原始
  session log"；`bsim publish` 在 log 不可达时退到 receipt-only。
- 现在的 `TRACE.md` 已带生成时间（本轮修复），但仍然是"有 log 才有内容"。

## 未决问题

1. 维持指针（现状）——接受交付后证据随 home 消失。
2. 在 `close` 时把"症状摘要"（events/turns/tool errors/last answer）固化进 run，
   不复制原始日志。这会让 run 自包含一部分执行事实，但要新增一个写入口。
3. 允许把原始 log 拷进 run（与 70 的"不复制"设计冲突，且体积/隐私成本高）。

## 下一步

owner 选 1/2/3。选 2 的话走一个 change：新增 `logs/session-summary.json`（或
`TRACE.md` 的一个稳定区块），由 `bsim close`/`publish` 写入，并让 `bsim trace`
在 log 缺失时读它、明确标注"冻结于 <时间>，非原始日志"。

## 方案与取舍

- **1 维持**：零成本，但"交付后还能追责"这条承诺做不到。
- **2 固化摘要**：run 自包含、可审计；代价是一个新的派生文件与它的过期语义。
- **3 复制日志**：最完整，违背既有设计，且把 home 里的隐私内容搬进用户项目。

## Change map

- change_count: pending
- changes: none
- carried_by: none
- why_this_many: the capability boundary is open until the owner picks an option; pending is the honest count
- not_split_because: both options land in the same bundle composition, so they cannot be split until the choice exists
- landing_order: none

## 验收标准

- 一个决策条目（D 行）写明选了什么、放弃了什么。
- 若选 2：log 缺失时 `bsim trace` 输出冻结摘要并标注时间与来源；有 log 时行为不变。
- 一个测试覆盖"log 已消失但摘要还在"的路径。
