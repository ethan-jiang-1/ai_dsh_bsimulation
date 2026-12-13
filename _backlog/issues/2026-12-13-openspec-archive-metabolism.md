---
status: 推敲中
opened: 2026-12-13
type: Task
---

# Issue: OpenSpec 归档生命周期与自动化代谢（STATUS 瘦身、门禁脱钩与里程碑冷切分）

## 问题与期望结果

本卡从 [2026-12-13-frozen-archive-rescan-cost](2026-12-13-frozen-archive-rescan-cost.md) 拆出，专门独立处理 **OpenSpec Archive（`openspec/changes/archive/`）** 的长期膨胀与门禁耦合问题（与通用过程池 `_backlog/_archive/` 完全脱钩；后者由 [2026-12-13-backlog-archive-metabolism](2026-12-13-backlog-archive-metabolism.md) 独立承担）。

- **问题**：`@fission-ai/openspec` 上游把 `openspec/changes/archive/` 当成只增不减的目录；本仓运行 53 天已累积 `556` 个变更目录 / `2,649` 个跟踪文件（占全仓 `git ls-files` 的 `55.2%`），且 [STATUS.md](../../openspec/changes/archive/STATUS.md)（126 KiB）与 [INDEX.md](../../openspec/changes/archive/INDEX.md)（167 KiB）随之持续膨胀。每次 `openspec:check` 还必须重扫全量 `archive` 目录做 `auditArchive`、`removedRequirementErrors` 与 `statusAuditErrors`。
- **期望结果**：在不破坏四象限权威（`openspec/specs/`、`rejected/`、`triggers.md`、`policies/`）、不违背 `@fission-ai/openspec` CLI 目录约定、且不丢失历史可追溯性的前提下，让 `openspec/changes/archive/` 的工作树体积、索引文件大小与门禁校验成本长期封顶在一个有界热窗内，并具备确定性自动化切分能力。

关联研究：专题 [openspec-archive.md](../research/2026-12-13-archive-lifecycle-and-metabolism/openspec-archive.md)、基线 [2026-12-13-archive-anatomy-and-coupling-baseline.md](../research/2026-12-13-archive-lifecycle-and-metabolism/2026-12-13-archive-anatomy-and-coupling-baseline.md) 与触发器 [T-033](../../openspec/triggers.md)。

## 当前情况

2026-12-13 实测画像（基线提交 `d19fa58e`）：

1. **体量与增速**：`openspec/changes/archive/` 共 **556** 个变更目录 / **2,649** 个跟踪文件（`7.03 MB` 逻辑体积 / `13 MB` 磁盘占用），同期活 `openspec/specs/` 仅 `17` 文件 / `163 KB`。近 30 天内归档 **407 个（73.2%，1,880 文件）**，`> 30` 天仅 `149` 个（`26.8%`）。
2. **文件结构**：`specs/**` delta（`424` 文件 / `755 KB`）仅占目录内文件 `16.0%`、字节 `10.9%`；`proposal.md` + `design.md` + `tasks.md` 占 **88.3%**；无 spec delta 的 process-only 变更占 **39.4%（219/556）**（`d92c2334` 已放宽纯维护 `0-change` 以减少后续增量）。
3. **`STATUS.md` 倾斜**：全文件 `129,498 B` 中，`## Process-only archive` 独占 **120,176 B（92.8%，230 行）**，其余高价值表（`Run-schema eras`、`Superseded or amended`、`Current-spec debt`、以及 `lines 297–311` 点名的 **11 条 `Load-bearing history`**）合计仅 `9,322 B`（`7.2%`）。
4. **`removedRequirementErrors` 扫描信噪比**：全量 556 个目录里仅 **24 个目录**含 `## REMOVED` 或 `## RENAMED` 节，去重后合计只有 **33 条 `REMOVED` + 7 条 `RENAMED FROM` = 40 条字符串**。
5. **专属耦合面**：
   - 上游 `@fission-ai/openspec` `2.1.1` 要求保留 `openspec/changes/archive/` 目录名；
   - [archive-status.ts](../../checks/gates/archive-status.ts#L55-L120) 强制 219 条 process-only 写进 `STATUS.md` 且双向校对原 `proposal.md` banner；
   - [openspec.ts](../../checks/gates/openspec.ts#L1752-L1795) 全量跑 `auditArchive` 与 `removedRequirementErrors`；
   - [archive-index.ts](../../tools/openspec/archive-index.ts#L69-L100) 全量重建 `INDEX.md`；
   - [surface.ts](../../checks/gates/surface.ts#L147) `FROZEN_ROOTS` 对 `openspec/changes/archive` 有非空耦合；
   - 非归档 Markdown 仅 6 条链接指向该树（4 条指向顶层索引，2 条在 [bug-fix.md](../../openspec/methods/bug-fix.md#L473-L475) 示例）；`openspec/rejected/` 中 118 处 `Origin:` 均为纯文本 ID。

## 未决问题

对应 [openspec-archive.md](../research/2026-12-13-archive-lifecycle-and-metabolism/openspec-archive.md) 的 `O1–O5`，需定性前拍板：

1. **O1（热窗口径）**：选用「发版边界优先 + 数量上限兜底（工作树留最近 50–80 个或当前周期）」，还是固定天数窗口（如 14 天；实测 30 天仅切走 26.8%）？
2. **O2（`STATUS.md` 瘦身）**：是否同意取消 [archive-status.ts](../../checks/gates/archive-status.ts#L90-L101) 对 `## Process-only archive` 的逐条强制列举，使 `STATUS.md` 从 `126 KiB` 降至 `~9 KiB`？
3. **O3（11 条 `Load-bearing history`）**：`STATUS.md` 点名的 11 条承重历史，是物理 Pin 留树，还是连同明确 Git Tag + 摘要说明一起出树保持可发现？
4. **O4（`removedRequirementErrors` 40 条退役名称）**：切分前验绿后，是抽取为一份轻量 tombstone 清单长期防回潮，还是出树后仅校验热窗？
5. **O5（Git 冷存锚点）**：复用既有发版 Tag（`0.6.x` 等）+ Epoch 清单记 1 行，还是用独立自定义 `refs/` 命名空间，还是纯 `git rm` 仅留切分前提交 SHA？

## 下一步

1. 对齐确认 `O1–O5` 取舍与 `T-033` 更新口径；
2. 补齐 `## 方案与取舍` 的最终落地方案与 `## Change map`（解耦 `archive-status` / `openspec` / `surface` 门禁 + 自动化切分与只读查档命令，预计为 `class: protected` 治理变更，需 `review: user`）；
3. 推进到 `待落地` 后通过 `pnpm openspec:new` 立项实施。

## 方案与取舍

<!-- 立卡/定性前先查相关域禁区与挂起条件：`pnpm openspec:rejected --domain repo` 与 `openspec/triggers.md`。 -->

### 禁区排查（[openspec/rejected/repo.md](../../openspec/rejected/repo.md)）

- **R-047**（禁止平行决策账本 / `notes/`）：本议题的 Epoch 清单或摘要只记录历史查档索引与出树元数据，绝不变成第二份决策账本；所有活跃契约与拒绝原因仍只住四象限。
- **R-048**（保持 `openspec/specs/` 语义纯度）：不向主 `specs/` 塞入仓库治理细则或历史目录清单。
- **R-050**（不原地重写冻结历史）：放弃“删掉旧变更里 `specs/**` delta 留在工作树”或“把多变更压成单文件留在工作树”的树内改写方案——出树前旧目录内容零改写、整棵原样锚定进 Git Tag/历史再 `git rm`。
- **R-056**（禁止手改生成的 `INDEX.md`）：`openspec/changes/archive/INDEX.md` 仍只由 `pnpm openspec:index` 生成，仅范围收敛至工作树内热窗目录。
- **R-049 / R-053 / T-033**：落地时遵循单一变更边界，不引入陈旧结果缓存；本卡直接承接并落地 `T-033` 涉及 `openspec/changes/archive/` 的长期代谢机制。

### 候选方向初筛（详见研究文档）

- 排除仅设水位线（工作树文件仍无限增长）和树内删 delta（仅减 10.9% 字节且违背 R-050）；
- 倾向**保留 `openspec/changes/archive/` 入口 + 热窗留树 + `STATUS.md` 拆掉 process-only 流水账 + 发版/阈值自动化冷切分**（配套 `openspec/changes/archive/<epochs>.md` / `<tombstones>.json`）。

## 验收标准

- AC1（门禁解耦）：`STATUS.md` 不再强制列举全部 process-only 归档（体积从 126 KiB 降至 <= 15 KiB），`archive-status`、`openspec`、`surface` 门禁支持只校验热窗 + 轻量固定清单，11 条 `Load-bearing` 可发现性不丢。
- AC2（体积与文件数受控）：落地切分后工作树 `openspec/changes/archive/` 仅保留约定热窗范围（较基线 556 目录 / 2,649 文件实现数量级下降且受上限约束），`openspec validate --all --strict` 与 `pnpm openspec:check` 全绿。
- AC3（自动化闭环与 Fail-closed 守门）：切分命令具备 dry-run 与前置守门（活跃变更/未结卡/断链拦截、`auditArchive` 与 `removedRequirementErrors` 全绿后才出树），且重复执行幂等。
- AC4（历史可达性）：配套只读查档验证证明任一已出树 change id 可从记录的 Git Tag/锚点完整读取 `proposal.md` 与 `design.md`。
- AC5（同步治理文档）：同步更新 `openspec/AGENTS.md`、`docs/engineering/repo-hygiene.md`（如适用）与 `openspec/triggers.md` `T-033` 状态，全套 `pnpm verify` 与 `pnpm test` 通过。
