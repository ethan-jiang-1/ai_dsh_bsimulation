---
status: 推敲中
opened: 2026-12-13
type: Task
---

# Issue: Backlog 归档按池分治与自动化 GC（bugs/issues/research 差异化代谢与账本固化）

## 问题与期望结果

本卡从 [2026-12-13-frozen-archive-rescan-cost](2026-12-13-frozen-archive-rescan-cost.md) 拆出，专门独立处理 **Backlog Archive（`_backlog/_archive/`）** 的膨胀与自动化清理（与 OpenSpec 规范体系完全无关；OpenSpec 侧由 [2026-12-13-openspec-archive-metabolism](2026-12-13-openspec-archive-metabolism.md) 独立承担）。

- **问题**：`_backlog/_archive/` 是纯非权威的过程卡片池，受零上游框架限制，却在 53 天内积累到 **1,141 个跟踪文件（`10.59 MB` 逻辑 / `13 MB` 磁盘，占全仓 `23.8%`）**。其中 `bugs/` 占 `710` 份且 `95.4%` 产生于近 30 天内，靠传统“超过 30 天清理”几乎清不动；同时 [research/README.md](../research/README.md#L92-L104) 底部的 20 条历史回顾链接、[research.ts](../../checks/gates/research.ts#L82-L184) 的双向目录检查、[escape-rate.ts](../../probes/analyze/escape-rate.ts#L329-L357) 和 [surface.ts](../../checks/gates/surface.ts#L147) 均假定全部归档卡留在工作树。
- **期望结果**：对 `bugs/`、`issues/`、`research/` 三类异质子池建立差异化、带引用安全守卫的自动化 GC 机制，在不丢 `Next BUG ID` 单调性与 `escape-rate` 长期统计的前提下，把 `_backlog/_archive/` 常驻工作树规模长期控在有界热窗内（优先以 `bugs/` 作为零包袱首批试点）。

关联研究：专题 [backlog-archive.md](../research/2026-12-13-archive-lifecycle-and-metabolism/backlog-archive.md)、基线 [2026-12-13-archive-anatomy-and-coupling-baseline.md](../research/2026-12-13-archive-lifecycle-and-metabolism/2026-12-13-archive-anatomy-and-coupling-baseline.md) 与触发器 [T-033](../../openspec/triggers.md)。

## 当前情况

2026-12-13 实测画像（基线提交 `d19fa58e`）：

1. **三池体量与年龄曲线迥异**：
   - **`bugs/`（710 份 / 5,730 KB，占 Backlog 归档 62.1% 文件 / 53.0% 体积）**：`<= 14 天` **399 份**、`<= 30 天` **677 份（95.4%）**、`> 30 天` 仅 **33 份（108 KB，4.6%）**。其修复代码、回归测试、[defect-families.json](../../probes/analyze/defect-families.json) 与 [Next BUG ID](../bugs/README.md#L14)（`721`）均已外化；`pnpm probe:escape-rate` 输出 `All History = 710`（归因 96.5%）vs `Recent 30 Days = 677`（归因 99.9%）。
   - **`issues/`（149 份 / 1,468 KB，占 13.0% 文件 / 13.6% 体积）**：`<= 30 天` 100 份、`> 30 天` 49 份（471 KB）。
   - **`research/`（82 归档题 / 283 题内文件 / 3,621 KB，占 24.8% 文件 / 33.4% 体积）**：含 `252` `.md` + `11` `.svg` + `7` `.png` + html/css 等；**47 题（140 文件 / 1,549 KB，42.8% 体积）已超过 30 天**。
2. **活跃区真实依赖极窄**：
   - 产品包 `packages/bizsim-pack/` **0 引用**；
   - 全仓非归档 Markdown 仅 **24 条**链接指向 `_backlog/_archive/`（[research/README.md](../research/README.md#L92-L104) 中 3 条指总索引 + 20 条在历史回顾段指向旧卡，以及 [snapshots/session/lead-short/README.md](../../snapshots/session/lead-short/README.md) 中 1 条）。
3. **本仓专属耦合面**：
   - [new.ts](../../tools/backlog/new.ts#L73-L99)：已有 `Next BUG ID` 计数器兜底，但缺单调防回退守卫；
   - [escape-rate.ts](../../probes/analyze/escape-rate.ts#L329-L357)：全史统计直接遍历 `_backlog/_archive/bugs/`；
   - [docs-links.ts](../../checks/gates/docs-links.ts#L46-L78)：`archivePointerErrors` 遍历 `_backlog/_archive/` 且活文档链接受 20 条回顾链接牵制；
   - [research.ts](../../checks/gates/research.ts#L82-L184)：强制 `_backlog/_archive/research/README.md` 索引的每个题目录在工作树存在；
   - [surface.ts](../../checks/gates/surface.ts#L147)：`FROZEN_ROOTS` 对 `_backlog/_archive` 存在非空要求；
   - [openspec.ts](../../checks/gates/openspec.ts#L1590) & [card.ts](../../tools/backlog/card.ts#L196-L208)：终态卡在树路径假定。

## 未决问题

对应 [backlog-archive.md](../research/2026-12-13-archive-lifecycle-and-metabolism/backlog-archive.md) 的 `B1–B4`，需定性前拍板：

1. **B1（`bugs/` 破解 95.4%<=30d 陷阱）**：工作树保留最近 `50–100` 张的**数量封顶**策略，还是随波次/发版清理，还是「14 天 且 <= 100 张」复合策略？
2. **B2（`issues/` 与 `research/` 各自热窗）**：`issues/` 是否按数量上限（如留最近 30–50 张）或 14–30 天滚出；`research/`（47 题已超 30 天）是否按 30–60 天窗口 + 晋升 `docs/` 核对后整目录出树？
3. **B3（切断活文档相对路径依赖）**：是否清理 [_backlog/research/README.md](../research/README.md#L92-L104) 底部历史回顾段的 20 条相对路径链接（改为纯卡号文本）？
4. **B4（冷史锚点与触发形态）**：出树前选「仅留摘要 SHA 直接 `git rm`」、「复用发版 Tag」还是「自定义 `refs/` 冷锚点」；日常是门禁容量告警 + 一键 GC 脚本，还是接进周期/发版自动化 PR？

## 下一步

1. 对齐确认 `B1–B4`（优先可考虑把 `bugs/` 作为 Phase 1 独立验证闭环）；
2. 补齐 `## 方案与取舍` 的具体解耦范围与 `## Change map`（视是否仅改 `tools/probes/checks` 决定 `0-change` 或 `skip_specs: true` 的 `1` change；若动 `checks/gates/` 或 `seam: gate`，按 `_backlog/AGENTS.md` 需 `review: user` 或独立 `subagent` 复核）；
3. 推进到 `待落地` 后按计划实施并记录实测减重数字。

## 方案与取舍

<!-- 立卡/定性前先查相关域禁区与挂起条件：`pnpm openspec:rejected --domain repo` 与 `openspec/triggers.md`。 -->

### 禁区排查（[openspec/rejected/repo.md](../../openspec/rejected/repo.md)）

- **R-050**（不原地篡改冻结记录）：禁止修改已归档卡内容（例如向老 bug 卡注入字段）；所有周期指标通过外部快照账本（如 `probes/analyze/<escape-history>.json`）固化，老卡原封不动保留在 Git 历史中后从工作树 `git rm`。
- **R-051**（严格区分 judge / show / operate）：GC 清理脚本放 `tools/backlog/`（operate），指标快照读取与查档放 `probes/analyze/`（show），容量与单调性守卫放 `checks/gates/`（judge），绝不混用动词面。
- **R-057**（研究架子结构边界）：`research` 题目录仍维持一级子目录闭集；改造只调整 `_backlog/_archive/research/README.md` 允许冷史摘要行与热窗目录共存。
- **R-049 / R-053 / T-033**：遵循单一边界不拆碎卡，不引入虚假缓存，承接 `T-033` 对 `_backlog/_archive/` 的代谢部分。

### 候选方向初筛（详见研究文档）

- 优先按子池分治，**先试跑 `bugs/`**：加固 `Next BUG ID` 单调不减守门 + 为 `escape-rate` 增加历史固化 JSON 拼接 + 跑 Fail-closed 活链守卫后滚出超额旧 bug 卡；随后再推进 `issues/` 断链清理与 `research/` 晋升后出树。

## 验收标准

- AC1（账本与编号安全）：`Next BUG ID` 具备单调不回退门禁（负测试证明调小即红）；`escape-rate` 在出树前后 `All History` 与 `Recent 30 Days` 核心统计值无缝衔接、数据不丢。
- AC2（Fail-closed 依赖守卫）：GC 工具在执行出树前自动扫描全仓活文档链接、活跃卡片与未结研究消费者；存在任何活跃引用时自动跳过或拒绝移除（含负测试证明）。
- AC3（减重与门禁通过）：试点落地后 `_backlog/_archive/` 工作树文件数较基线（1,141 跟踪文件）大幅下降并受热窗上限约束；`docs-links`、`research`、`openspec`、`surface` 与 `pnpm verify` 全绿。
- AC4（可追溯性）：提供只读查档手段或明确的 Git 锚点记录，证明已出树卡原文仍可确定性还原。
- AC5（同步规则）：同步更新 `_backlog/AGENTS.md`、`_backlog/bugs/README.md`、`_backlog/research/README.md` 与 `openspec/triggers.md` `T-033`。
