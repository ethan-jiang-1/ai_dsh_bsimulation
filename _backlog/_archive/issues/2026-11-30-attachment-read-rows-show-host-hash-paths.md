---
status: 已结
opened: 2026-11-30
type: 未定
review: skipped
reviewed: 2026-11-30
review_note: 0-change vendor-gap record: fix needs read-only vendor/dsh; mitigation/convergence landed (BUG-325 bounded asks / BUG-328 copy half / D151 compact default); T-029/30/31 owns the vendor-bump re-decision; AC1–AC3 itemized in 落地关联
---

# Issue: Conversation read rows show content-addressed attachment paths to business readers; display the leaf filename form

## 问题与期望结果

2026-11-30 实证（BUG-328 症状 b 半）：`对话` 页的 `读取` 行显示 `~/…/attachments/v1/files/<sha前2>/<sha>/<原文件名>` —— 业务读者看到的是宿主内容寻址哈希目录，不是自己那份文件名形态。机制（vendor 源）：`ui-tool/src/client/tool/models/tool-call-model.ts:257-261` 的 `argumentSummary` 用 `abbreviateHomePath(relativizeToCwd(...))`；附件的存储路径本身含真实文件名（`attachment-local/src/file-store.ts:68-77`）。

期望：附件库路径的 read 行向业务读者显示叶子文件名形态（或可点击的附件卡片），`轨迹`/技术明细保留原样绝对路径。

## 当前情况

- 提示层无法改变（read 工具需要真实路径）；pack 客户端无附件 basename 逻辑。
- 备选（重）：pack 经 `tool.call.toolview` 键槽接管 `read` 行渲染——会复制宿主整行展示事实（打开链接/浏览/图片变体），BUG-328 的 design.md 已记为拒绝项。
- 相关：BUG-328 卡（`_backlog/_archive/bugs/`）已修模型文案半；本卡为宿主渲染半。
- 2026-12-01 定性：**宿主缺口**——`argumentSummary` 的行内文案在 `vendor/dsh/packages/client/ui-tool`，铁律只读。A 卡 `pack-compact-transcript-detail-default`（D151）已把工作明细默认档声明为 compact，read 行在组标题中的命令/路径明细对业务读者默认折叠；但行卡片本体仍显示缩写路径——本卡记录的是这半。卡即记录 + T-031 触发器 owns vendor-bump 再决策。

## 未决问题

- none：定性已定（宿主缺口；重接管路径已按 BUG-328 design 拒绝；T-031 owns revisit）。

## 下一步

- 关闭：`pnpm backlog:move 2026-11-30-attachment-read-rows-show-host-hash-paths --status 已结 --review skipped --note "0-change vendor-gap record"`；vendor bump 改 `argumentSummary` 的附件形态或出附件卡片时由 [triggers](../../openspec/triggers.md) T-031 重开。

## 方案与取舍

- 选：0-change 关闭为"宿主缺口记录"——本卡保留机制坐标（`argumentSummary` 的缩写链、附件存储路径含真实文件名）；`openspec/triggers.md` 新增 T-031（观察条件：宿主 bump 让附件库路径的 read 行显示叶子文件名或出可点击附件卡片；再开动作：小 change 采纳宿主显示面，退役"业务读者看到哈希路径"的已知事项）。
- 否 A：pack 经 `tool.call.toolview` 接管 read 行渲染：拒绝——BUG-328 design 已记为拒绝项（复制宿主整行展示事实：打开链接/浏览/图片变体），维护面大且与宿主演进并行成第二套。
- 否 B：客户端补丁改 `argumentSummary` 输出：不可行——该函数在 vendor，同 A。
- 否 C：把文件名写进提示层让模型复述：拒绝——提示层无法改变 read 工具需要真实路径的事实，模型复述是伪造的展示面。
- 取舍：D151 的 compact 默认档已把组标题里的命令/路径明细对业务读者默认折叠（症状的主要暴露面已收敛）；行本体显示哈希路径保留为已知事项，由 T-031 在宿主出显示面时收口。

## 验收标准

- AC1: 本卡记录宿主缺口的机制坐标（`argumentSummary` 缩写链、附件路径含真实文件名、`toolview` 接管的拒绝项指针）。
- AC2: `openspec/triggers.md` 有 T-031 行：触发器可观察（宿主 bump 出叶子文件名形态或附件卡片）、再开动作明确（采纳宿主显示面）、状态 active。
- AC3: 关闭理由落在 `## 落地关联` 的 `- change: none (...)`，指向已落收敛（D151 compact 默认档）与 T-031——无静默。

## Change map

- change_count: 0
- changes: none
- why_this_many: none: vendor gap — the display fix lives in read-only `vendor/dsh` (`ui-tool` argumentSummary); the card is the host-gap record, D151's compact default already folds the group-title exposure, and triggers.md T-031 owns the vendor-bump re-decision
- not_split_because: 单一宿主显示面缺口；重接管路径已被 BUG-328 design 拒绝——0-change 记录 + 触发器是同一事务
- landing_order: 1/1

## 落地关联

- change: none (vendor gap recorded; the fix needs `vendor/dsh`; the group-title exposure folded by D151 `pack-compact-transcript-detail-default`; revisit owned by triggers.md T-031)
- AC1: `_backlog/issues/2026-11-30-attachment-read-rows-show-host-hash-paths.md` :: 当前情况（机制坐标 + BUG-328 design 拒绝项指针）
- AC2: `openspec/triggers.md` T-031 行
- AC3: `_backlog/issues/2026-11-30-attachment-read-rows-show-host-hash-paths.md` :: 落地关联 `- change: none (...)` 理由行
