---
status: 已结
opened: 2026-12-13
type: Task
review: agent
reviewed: 2026-12-13
reviewer: subagent:ed280890-15fe-4c8f-94c4-66a0ef82451f
review_note: AC1: _backlog/_archive/{ledger,escape-stats}.json schema v1 + HEAD deletion guard + nextBugIdFloor=660 monotonic floor verified (backlog-gc.test.ts, new.ts); AC2: pre/post-GC escape-rate --json & --families --json parity asserted exact 0-diff (total=710, recent30=677) + commutative firstAsset + >90d rollup folding (escape-rate.test.ts, backlog-gc.test.ts); AC3: docs-links pruned/typo resolution + surface coveredRedirects (--strict-warnings 0 errors/warnings) + research linkless cold summary checks pass (surface.test.ts, research-shape.test.ts); AC4: backlog:gc default --dry-run, live link/inline/active/gitignored pins, dirty-file refusal, chunked git rm, and steady-state --dry-run pruned=0 verified (backlog-gc.test.ts); AC5: backlog:history restores BUG-001, colliding stems via --pool/path-prefix, and research --list/--file from epochs[].parentSha under shallow-independent daily gates (backlog-history.test.ts); AC6: _backlog/_archive/ reduced 1,141 -> 242 tracked files (ledger.json 24L/9.8KB + escape-stats.json 33L/18.7KB + _archive/AGENTS.md), docs synced (_backlog/AGENTS.md 51 non-empty lines), verify --strict-warnings 31/31 + test:checks 99/819 + test:docs 140/140 + test:spec 138/1392 + lint + typecheck all PASS.
---

# Issue: Backlog 归档按池分治与自动化 GC（bugs/issues/research 差异化代谢与账本固化）

## 问题与期望结果

本卡从 [2026-12-13-frozen-archive-rescan-cost](2026-12-13-frozen-archive-rescan-cost.md) 拆出，专门独立解决 **Backlog Archive（`_backlog/_archive/`）** 的长期物理膨胀与自动化代谢问题（与 OpenSpec 契约体系完全无关；OpenSpec 侧由 [2026-12-13-openspec-archive-metabolism](2026-12-13-openspec-archive-metabolism.md) 独立承担）。

- **问题**：`_backlog/_archive/` 属非权威过程卡片池，零上游 CLI 束缚，却在 53 天内涨至 **1,141 个跟踪文件（`10.59 MB` 逻辑 / `13 MB` 磁盘，占全仓 `git ls-files` 的 `23.8%`）**。其中 `bugs/` 占 `710` 份且 `95.4%` 产自近 30 天，单纯靠“超过 30 天清理”几乎清不动；而若直接删除旧卡，会被 `docs-links` 互引检查、`surface` `--strict-warnings` 重定向覆盖告警、`escape-rate` 近 30 天统计丢失与 `Next BUG ID` 单调性四处卡住。
- **期望结果**：在不改动 `_backlog/` 活跃三池、不降低任何门禁严格度、且浅克隆（`--depth=1`）完全零依赖的前提下，落地 **L0（有界热窗工作树）+ L1（单一 $O(1)$ 机读冷账本 `ledger.json`）+ L2（Git 历史按需直达）** 三层物理渐进披露架构与自动化 GC 工具，把 `_backlog/_archive/` 常驻文件数从 `1,141` 长期压定在 **~160–220 文件（<= 250 文件）**。

关联研究：定稿专题 [backlog-archive.md](../research/2026-12-13-archive-lifecycle-and-metabolism/backlog-archive.md)、基线 [2026-12-13-archive-anatomy-and-coupling-baseline.md](../research/2026-12-13-archive-lifecycle-and-metabolism/2026-12-13-archive-anatomy-and-coupling-baseline.md) 与触发器 [T-033](../../../openspec/triggers.md)。

## 当前情况

2026-12-13 实测画像（基线提交 `d19fa58e`）：

1. **三池体量与年龄曲线迥异**：
   - **`bugs/`（710 份 / 5,730 KB，占 Backlog 归档 62.1% 文件 / 53.0% 体积）**：`<= 14 天` **399 份**、`<= 30 天` **677 份（95.4%）**、`> 30 天` 仅 **33 份（108 KB，4.6%）**。修复代码、永久回归测试、[defect-families.json](../../../probes/analyze/defect-families.json) 与 [Next BUG ID](../../bugs/README.md#L14)（`721`）均已外化；`pnpm probe:escape-rate` 输出 `All History = 710`（归因 `96.5%`）vs `Recent 30 Days = 677`（归因 `99.9%`），`fixed P0/P1 missing attribution = 0`。
   - **`issues/`（149 份 / 1,468 KB，占 13.0% 文件 / 13.6% 体积）**：`<= 30 天` 100 份、`> 30 天` 49 份（471 KB）。
   - **`research/`（82 归档题 / 283 题内文件 / 3,621 KB，占 24.8% 文件 / 33.4% 体积）**：含 `252` `.md` + `11` `.svg` + `7` `.png` + html/css 等；**47 题（140 文件 / 1,549 KB，42.8% 体积）已超过 30 天**。
2. **历史先例（`2026-11-02 pruning`）**：[_backlog/_archive/README.md](../README.md#L11-L17) 记录提交 `c3896ef0` 曾手工 `git rm` 一批归档 issue/bug（仅留被活页引用的少数文件），证明工作树不留旧卡对开发零伤害，但因当时缺少机读冷账本与自动化 GC 闭环，40 天后回涨至 `1,141` 文件（且页内还残留已退役 `decisions.md` 引用）。
3. **活跃区真实依赖极窄**：产品包 `packages/bizsim-pack/` **0 引用**；非归档 Markdown 仅 **24 条**链接指向 `_backlog/_archive/`（[research/README.md](../../research/README.md#L92-L104) 中 3 条指总索引 + 20 条底部回顾散文墙指向旧卡，以及 [snapshots/session/lead-short/README.md](../../../snapshots/session/lead-short/README.md) 中 1 条）。
4. **源码级耦合与 3 个必解暗坑**：
   - **暗坑 1（[docs-links.ts](../../../checks/gates/docs-links.ts#L65-L76)）**：`archivePointerErrors` 扫描仍在 `_archive/{issues,bugs}/` 里的卡，凡卡内反引号引用了 `` `_backlog/...` `` 路径，强制对方在活跃池或 `_archive/` 在盘存在——热窗卡互引已出树老卡会立刻变红。
   - **暗坑 2（[surface.ts](../../../checks/gates/surface.ts#L561-L563)）**：`ledgerUseErrors` 对重定向表无冻结引用的行发 warning，在 CI `--strict-warnings` 下直接阻断变红；且要求 `FROZEN_ROOTS` 下两归档区均非空。
   - **暗坑 3（[escape-rate.ts](../../../probes/analyze/escape-rate.ts#L329-L358)）**：全史遍历 `_backlog/_archive/bugs/`；且按数量留近 60 张时，同时清掉大量近 30 天内产生的 bug，仅做单总和汇总会导致 `Recent 30 Days` 失真。
   - **天然兼容点（[research.ts](../../../checks/gates/research.ts#L71-L77)）**：`indexedThreads` 仅匹配目录链接（目标形如 `<slug>/README.md` 的 Markdown 链接）；冷史摘要行（纯反引号题名无目录链接）天然免于在盘存在校验。
   - **编号接驳点（[new.ts](../../../tools/backlog/new.ts#L73-L99) & [card.ts](../../../tools/backlog/card.ts#L196-L208)）**：`new.ts` 已读 `Next BUG ID` 计数器兜底，但缺单调防回退守卫。

## 已拍板决策

Owner 于 `2026-12-13` 对 `B1–B4` 终定拍板（详见 [backlog-archive.md](../research/2026-12-13-archive-lifecycle-and-metabolism/backlog-archive.md)）：

1. **B1（三子池热窗刻度）**：`bugs/` 留最近 **60 张**（按编号倒序，破解 `95.4% <= 30d` 陷阱）；`issues/` 留最近 **30 张**；`research/` 留归档后 **30 天内**（出树须显式 `--include-research` 确认已完成向 `docs/`/`rejected/` 的常青晋升核对）。
2. **B2（物理分层选型）**：一步到位走 **L0（活跃三池不动 + 有界热窗）+ L1（单一 `ledger.json` 冷账本）+ L2（`git rm` 出工作树、按需从 Git 历史直读）**；**明确否决**工作树内建 `_cold/` 过渡子目录与 `YYYY-MM/` 按月拆分。
3. **B3（活文档清理）**：移除 [research/README.md](../../research/README.md#L92-L104) 底部 20 条历史回顾相对路径链接（改为指路 `_archive/research/README.md` 与冷账本），更新 [_backlog/_archive/README.md](../README.md) 去掉过时 `decisions.md` 引用；被 `snapshots/` 等其他活文档相对链接引用的老卡由 GC Fail-closed 自动跳过保留。
4. **B4（冷史锚点与三面分工）**：`ledger.json` 中 `epochs[]` 记录切分前**父提交 SHA**（零新增 Git Tag 污染）；门禁增加软容量超限提示（`judge`）、新增 `pnpm backlog:gc`（`operate`，默认 `--dry-run`）、新增 `pnpm backlog:history`（`show`）。

## 下一步

按同一原子 change 内的 3 个有序实施切片推进：

1. **Slice 1（地基与 5 处解耦，先不删历史卡）**：
   - 定义 `_backlog/_archive/<ledger>.json`（`ledger.json` schema v1）解析/校验与 `nextBugIdFloor` 单调防回退守卫；
   - 清理 `_backlog/research/README.md` 底部 20 条历史相对链接与 `_backlog/_archive/README.md` 过期引用；
   - 升级 `tools/backlog/new.ts`、`checks/gates/docs-links.ts`、`checks/gates/surface.ts`、`probes/analyze/escape-rate.ts`、`checks/gates/research.ts` 接入 `ledger.json` 并补全负测试与 `escape-rate` 出树前后等价单测。
2. **Slice 2（确定性 GC 与只读查档工具）**：
   - 新增 `tools/backlog/<gc>.ts`（`pnpm backlog:gc`，支持 `--dry-run` 默认 / `--apply`、`--pool bugs|issues|research|all`、`--include-research`，内建 Fail-closed 活链/活跃卡/活跃 OpenSpec 变更跳过守卫）；
   - 新增 `probes/analyze/<backlog-history>.ts`（`pnpm backlog:history <id>`）；
   - 在门禁增加软容量提示（如总归档 > 250 文件或 `bugs/` > 120 张）。
3. **Slice 3（首轮分池代谢验证与文档同步）**：
   - 先执行 `pnpm backlog:gc --pool bugs --apply`（710 → 60）实测 `escape-rate` 零漂移，再执行 `issues`（149 → 30）与 `research`（82 题 → 近 30 天热窗）；
   - 同步更新 `_backlog/AGENTS.md`（严守 [process.ts](../../../checks/gates/process.ts#L127-L130) 55 行预算）、`_backlog/README.md`、`_backlog/bugs/README.md`、`_backlog/research/README.md`、`_backlog/_archive/README.md`、`docs/engineering/surfaces.md` 与 `openspec/triggers.md` `T-033`。

## 方案与取舍

### 定版架构：三层物理渐进披露（L0 / L1 / L2）

- **L0（工作树热面）**：`_backlog/{issues,bugs,research}/` 活跃池（结构零改动）+ `_backlog/_archive/{bugs,issues,research}/` 有界热窗（`bugs <= 60`、`issues <= 30`、`research` 归档 <= 30 天）。
- **L1（按消费者拆分的两份 $O(1)$ 机读冷快照，均对浅克隆 `--depth=1` 零依赖）**：
  - `_backlog/_archive/ledger.json`（~9.5 KB / ~25 行，门禁与查档核心索引）：
    - `schema`: `1`
    - `watermark.nextBugIdFloor`: 已出树最大 BUG 编号（只增不减）；
    - `coveredRedirects`: 被出树卡覆盖过的退休路径去重数组（用于 `surface` 合并覆盖集，`--strict-warnings` 零假红）；
    - `epochs[]`: 每批切分紧凑单行 `{ id, date, parentSha, counts, bugs, legacyBugs?, issues, research[] }`（`research` 仅存 slug，中文一句话结论仅住 `_archive/research/README.md` `## 冷史摘要`）；累积 `prunedIds` 由读取器从 `epochs[]` 内存派生（不存双份）。
  - `_backlog/_archive/escape-stats.json`（~18.7 KB / ~33 行，仅供 `escape-rate` 与 `gc` 读写，实现渐进披露隔离）：
    - `schema`: `1`
    - `recentDailyBuckets`: 仅保留近 `90` 天内被出树 bug 的按日单行桶；
    - `historicalRollup`: 超过 `90` 天或缺失日期的统计折叠入单一汇总对象——保证 `All History` 与 `Recent 30 Days`（及任意 `--days <= 90`）精确等价，且 `firstAsset` 取字典序最小值保证与扫描顺序无关。
  - 同步新增 [`_backlog/_archive/AGENTS.md`](../AGENTS.md) 承载目录内本地护栏与容错规则。
- **L2（Git 历史对象库，按需直达）**：`pnpm backlog:history <id>` 查 `ledger.json` 的 `epochs[]` 定位 `parentSha` 后运行 `git show <parentSha>:<path>`；常规构建、测试、`verify`、`backlog:new`、`probe:escape-rate` **100% 仅依赖 L0 + L1，对浅克隆（`--depth=1`）零依赖**。

### 被否决的备选方案

1. **否决在 `_backlog/_archive/` 内设 `_cold/` 子目录 + `.rgignore` 软隔离**：1 年后 `_cold/` 将涨至 6,000–10,000 文件，背离面向开源贡献者的开发套件卫生原则（[repo-hygiene.md](../../../docs/engineering/repo-hygiene.md)）；工作树内 `.rgignore` 挡不住 GitHub Web、`IDE` 索引与 `git ls-files`；且未来删冷区还要交第二遍迁移税，不如一步到位（~350–450 行干净 TS）。
2. **否决按月拆 `YYYY-MM/` 子目录**：95.4% 的 bug 集中在最近 30 天（同一月），按月无法有效分批且打散 6 处现有路径契约。
3. **否决额外打一批 `refs/tags/` 或独立 `orphan` 分支**：Backlog 属于“过去了就过去了”的非权威过程池，`epochs[]` 记父提交 SHA 共享 packfile、对 `git clone/fetch` 握手零开销最合算。

### 禁区排查（[openspec/rejected/repo.md](../../../openspec/rejected/repo.md)）

- **R-047**（禁止平行决策账本 / `notes/`）：不新增顶层或 `_backlog/plans/`；`ledger.json` 是纯机读历史索引与统计聚合数据，不是决策账本，严守三池结构不变。
- **R-049**（不按文件/层拆碎 change）：账本 schema、5 处接驳、GC/查档工具与首轮清扫合并为单一治理变更 `backlog-archive-metabolism`。
- **R-050**（不原地篡改冻结记录）：禁止修改已归档卡内容；所有周期统计与索引外部化至 `ledger.json`，老卡原样封存于 Git 历史并从工作树 `git rm`。
- **R-051**（严格区分 judge / show / operate）：GC 脚本放 `tools/backlog/`（operate），历史查看探针与 `escape-rate` 放 `probes/analyze/`（show），单调/容量/链接校验放 `checks/gates/`（judge），且登记进 `docs/engineering/surfaces.md` 与 `README.md` 索引表。
- **R-053**（不引入陈旧结果缓存、不放松基线）：`ledger.json` 是经门禁确定性算出的已密封历史统计与真实切分记录，非本地跳过缓存；单调守卫只增不减。
- **R-057**（研究架子结构边界）：不破坏题目录一级子目录闭集；`_backlog/_archive/research/README.md` 用无目录链接冷史摘要行区隔热窗。
- **T-033**：本卡直接承接并落地 `openspec/triggers.md` `T-033` 中 `_backlog/_archive/` 的长期代谢部分。

## Change map
- change_count: 1
- changes: backlog-archive-metabolism
- carried_by: none
- why_this_many: 1 — 机读冷账本 schema、5 处门禁/探针接入、确定性 GC/查档工具与首轮分池清理共享同一数据契约与单调守卫，必须作为单一原子治理变更（`skip_specs: true`，`seam: gate`）整体落地与验证。
- not_split_because: 遵循 R-049，不按文件或层拆成多份 change；Slice 1–3 为同一 change 内的有序实施与验证阶段。
- landing_order: `backlog-archive-metabolism`（Slice 1 账本与 5 处解耦 → Slice 2 GC/查档工具与容量提示 → Slice 3 分池试跑 `bugs`→`issues`→`research` 与文档同步；触及 `checks/gates/` 需 `review: user` 或独立 `subagent` 复核）。

## 验收标准

- AC1（账本与编号安全）：`ledger.json` 与 `escape-stats.json` 具备完整 schema 校验、对 `HEAD` 基线的删除防绕过守卫与 `watermark.nextBugIdFloor` 单调不回退门禁（负测试证明调小 `nextBugIdFloor`、删空已提交账本或低于热窗/活卡最大号必红）；`new.ts` 分配新 BUG ID 永不回退。
- AC2（统计逐项等价）：单测与实跑均证明 `escape-rate` 在部分/全部历史 bug 卡出树前后的 `All History` 与 `Recent 30 Days` 全部字段（total、P0/P1、severity、attribution、lanes、escaped barriers、top suites、顺序无关 `firstAsset`）逐项精确相等，且超过 90 天的日桶可正确折叠入 `historicalRollup`。
- AC3（门禁精确闭环）：`docs-links` 对热窗互引已出树 `prunedIds` 合法放行，但对拼错 ID 的假引用仍必红（含负测试）；`surface` 合并 `coveredRedirects` 后在 `--strict-warnings` 下零假红，且允许 `_backlog/_archive` 缩减或清空；`research` 支持 `_archive/research/README.md` 冷史无链接摘要段。
- AC4（Fail-closed 守卫与幂等性）：`pnpm backlog:gc` 默认 `--dry-run` 不写盘；存在活文档相对链接、活跃卡引用、活跃 OpenSpec 变更引用或未入库本地 gitignored 工件时自动跳过并具名报告（含负测试）；未提交/脏归档文件拒绝 `--apply`；`--apply` 重复运行幂等且经 `git rm` 同步更新 Git 索引并保持热窗数量上限。
- AC5（按需还原与浅克隆独立）：`pnpm backlog:history <id> [--pool bugs|issues|research] [--file <rel>] [--list]` 可从 `epochs[]` 锚定父提交还原已出树卡原文（并支持同名 issue/research 歧义消解）；日常 `pnpm verify`、`pnpm test:checks`、`pnpm backlog:new` 与 `pnpm probe:escape-rate` 在不含深层 Git 历史的环境下全部正常执行。
- AC6（首轮落地实测与文档同步）：完成 Slice 3 首轮分池清理后，`_backlog/_archive/` 跟踪文件数从 `1,141` 降至 `<= 250`；`_backlog/AGENTS.md`（<= 55 行）、`_backlog/_archive/AGENTS.md`、`_backlog/README.md`、`_backlog/_archive/README.md`、`_backlog/research/README.md`、`tools/README.md`、`probes/README.md`、`probes/analyze/README.md`（保持 `docs/engineering/surfaces.md` 组级分类约定不变）与 `T-033` 同步完成；`pnpm verify --strict-warnings` 与 `pnpm test:checks` 全绿。

## 落地关联

- change: `backlog-archive-metabolism` (archived 2026-12-13)
