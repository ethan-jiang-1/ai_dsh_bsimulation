# Design

## Context

`_backlog/research/` 在 2026-10-30 被重整成「研究题 = 目录 + 题名页」，归档区同步改成 37 个题名页
目录。形状规则写在 [`_backlog/research/README.md`](../../../../_backlog/research/README.md)，但只是约定；
`pnpm openspec:check` 只校验 `_backlog/issues` 与 `_backlog/bugs` 的卡形状（`checkCardShape`）。

同一天盘面实测（规则设计的事实基线）：活跃 shelf 1 个题名目录、9 份材料；归档 shelf 37 个题名目录、
42 份材料。五条结构规则在两边都是 0 违规；材料 frontmatter 则是活跃 2/9、归档 16/42 有。

`pnpm verify` 的 gate 列表已包含 `openspec`，而 `pnpm openspec:check` 只是直接调用
`checkOpenSpec()`。这一点决定了落点。

## Goals / Non-Goals

**Goals**

- 让「题名页缺行 / 索引漏登 / shelf 根落平铺文件 / 材料没点名」在 `pnpm verify` 里变成红色失败，
  并在错误信息里点名文件与规则。
- 活跃区与归档区共用一份规则，避免两套标准。
- 今天加进去就是绿的，不逼着改历史正文。

**Non-Goals**

- 不判断证据质量、研究结论或卡的生命周期是否正确。
- 不引入材料 frontmatter 规则（没有消费者，且会迫使改 7 份活跃材料或给 42 份归档写例外）。
- 不新增 gate 名称、不改 `backlog:status` 的输出形状（它已在 2026-10-30 改完）。
- 不改变任何产品运行路径。

## Decisions

1. **落在 `checkOpenSpec()`，不新开 verify gate。** `pnpm verify` 已跑这个 gate，`pnpm openspec:check`
   也直接调它；一处实现、两条入口。规则体放新模块 `checks/gates/research.mjs`，由 `openspec.mjs`
   导入调用，避免把 645 行的门禁文件继续堆大。
2. **两个 shelf 同一套规则。** 归档区曾经就是腐烂发生地；今天两边都零违规，没有理由只查一半。
   「生效边界」由 `CARD_POOLS` 的 shelf 常量表达，而不是靠日期判断。
3. **只查根级 `.md` 材料；资产不入门禁。** `candidates/` 是草稿池（`backlog:status` 已单独报告）；
   二进制资产与资产子目录按 hygiene 规则常是本地产物，fresh clone 里可能根本不存在——把它们写进
   门禁会让结果随环境变红。资产「按组点名」继续是 README 约定，门禁不判。
4. **点名 = 题名页文本里出现该文件的 basename。** 与 README 维护习惯一致（材料表逐行放链接）；
   用 basename 而不是完整相对路径，允许题名页写相对链接或纯文本点名。
5. **错误信息带 shelf 相对路径与规则名。** 例：`research/2026-10-29-.../README.md: title page does not name 2026-10-30-live-observations.md`。

## Alternatives

- **新开 `backlog` verify gate**：定位更贴「结构 gate」，但 `pnpm openspec:check` 就不再覆盖 research，
  两条入口各写一遍规则，正是要避免的漂移。放弃。
- **只查活跃 shelf**：归档区已经腐烂过一次；今天零违规，放弃一半没有收益。放弃。
- **本轮一并查 frontmatter**：要么改 7 份活跃材料，要么给 42 份归档写 37 条例外，且没有消费者。放弃。
- **不加门禁，只靠 README 约定**：就是上一版的做法，已验证会腐烂。放弃。

## Risks / Trade-offs

- **误报风险**：题名页写了个相近但不完全的文件名（例如省略日期前缀）会红。取舍是「点名必须逐字」，
  换取可机械判断；README 已要求材料表逐行写链接，实践成本低。
- **职责扩宽**：`openspec` gate 的名字变窄于职责（现在还管 research shelf）。接受：规则只有一个 owner
  比第二个 gate 名称更重要；gate 的文档串同步说明。
- **归档冻结**：归档区历史正文不会被规则逼迫改写；如果将来要加 frontmatter 覆盖归档，需要单独 change。
- **性能**：两个 shelf 共 38 个目录、51 份材料，同步读一遍远小于现有 openspec CLI 调用。

## Migration Plan

无需迁移：今日仓库已满足五条规则。落地顺序是「先写失败夹具、再写规则、再接 `checkOpenSpec`」，
最后跑一次真实仓库确认零告警。回滚只需删除新模块与一处 import/调用，不触碰数据。
