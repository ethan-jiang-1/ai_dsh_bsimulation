---
status: 已结
opened: 2026-12-13
type: Task
review: agent
reviewed: 2026-12-13
reviewer: subagent:3fbac8df-0a90-4cc9-92ca-f6dc1e4d3da6
review_note: AC1: openspec/changes/archive/STATUS.md (9468B), checks/gates/archive-status.ts, tests/checks/openspec/status-audit.test.ts; AC2: tools/openspec/archive-ledger.ts, checks/gates/lib.ts, checks/gates/surface.ts, tools/openspec/new-change.ts, tests/checks/openspec/openspec-gc.test.ts, tests/checks/gates/surface.test.ts; AC3: tools/openspec/gc.ts, tests/checks/openspec/openspec-gc.test.ts; AC4: probes/analyze/openspec-history.ts, tests/checks/analyze/openspec-history.test.ts; AC5: tools/openspec/archive-index.ts, openspec/changes/archive/INDEX.md, tests/checks/openspec/archive-index.test.ts; AC6: openspec/changes/archive/ (49->50 hot dirs), openspec/AGENTS.md, openspec/config.yaml, openspec/triggers.md, docs/engineering/surfaces.md, pnpm verify --strict-warnings (31 gates), pnpm test:checks (101/828), openspec validate --archived & list --archived --json
---

# Issue: OpenSpec 归档生命周期与自动化代谢（STATUS 瘦身、门禁脱钩与有界热窗）

## 问题与期望结果

本卡从 [2026-12-13-frozen-archive-rescan-cost](../../issues/2026-12-13-frozen-archive-rescan-cost.md) 拆出，专门独立处理 **OpenSpec Archive（`openspec/changes/archive/`）** 的长期膨胀与定制门禁耦合问题（与通用过程池 `_backlog/_archive/` 完全脱钩；后者由 [2026-12-13-backlog-archive-metabolism](2026-12-13-backlog-archive-metabolism.md) 独立承担）。

- **问题**：`@fission-ai/openspec` 上游把 `openspec/changes/archive/` 当成只增不减的目录；本仓运行 53 天已累积 **556 个变更目录 / 2,649 个跟踪文件（`7.03 MB` 逻辑体积 / `13 MB` 磁盘占用，占全仓 `git ls-files` 的 `55.2%`）**，且 [STATUS.md](../../../openspec/changes/archive/STATUS.md)（126 KiB）与 [INDEX.md](../../../openspec/changes/archive/INDEX.md)（167 KiB）随之持续膨胀。每次 `openspec:check` 还要重扫全量 `archive` 目录跑 `auditArchive`、`removedRequirementErrors` 与 `statusAuditErrors`，同时每次无 spec 变更归档都得往 `STATUS.md` 追加千字流水账。
- **期望结果**：在不破坏四象限权威（`openspec/specs/`、`rejected/`、`triggers.md`、`policies/`）、严格兼容 `@fission-ai/openspec` CLI 目录约定、且浅克隆（`--depth=1`）完全零依赖的前提下，落地 **L0（保留 `openspec/changes/archive/` 壳 + 最新 `50` 变更热窗）+ L1（瘦身 `STATUS.md` ~9 KB + 热窗 `INDEX.md` + 单一机读 `ledger.json`）+ L2（Git 主干 `parentSha` 历史按需直达）** 三层架构与自动化 GC 工具，把工作树目录从 `556` 长期压定在 **`<= 50` 热窗（~250 文件）** 并消灭 `## Process-only archive` 无效维护税。

关联研究：定稿专题 [openspec-archive.md](../../research/2026-12-13-archive-lifecycle-and-metabolism/openspec-archive.md)、基线 [2026-12-13-archive-anatomy-and-coupling-baseline.md](../../research/2026-12-13-archive-lifecycle-and-metabolism/2026-12-13-archive-anatomy-and-coupling-baseline.md) 与触发器 [T-033](../../../openspec/triggers.md)。

## 当前情况

2026-12-13 实测画像（基线提交 `d19fa58e`）与源码级耦合全盘查：

1. **体量与增速**：`openspec/changes/archive/` 共 **556** 个变更目录 / **2,649** 个跟踪文件（`7.03 MB` 逻辑 / `13 MB` 磁盘），同期活 `openspec/specs/` 仅 `17` 文件 / `163 KB`。近 30 天内归档 **407 个（73.2%，1,880 文件）**，`> 30` 天仅 `149` 个（`26.8%`）——单纯按 30 天时间窗几乎切不动，必须数量封顶。
2. **文件结构**：`specs/**` delta（`424` 文件 / `755 KB`）仅占目录内文件 `16.0%`、字节 `10.9%`；`proposal.md` + `design.md` + `tasks.md` 占 **88.3%**；无 spec delta 的 process-only 变更占 **39.4%（219/556）**（`d92c2334` 已放宽纯维护 `0-change` 从源头减缓后续流入）。
3. **`STATUS.md` 92.8% 纯属强制流水账**：全文件 `129,498 B` 中，`## Process-only archive` 独占 **120,176 B（92.8%，230 行）**；高价值区段（`Run-schema eras`、`Superseded or amended`、lines 297–311 点名的 **11 条 `Load-bearing history`**、`Current-spec debt`）合计仅 `9,322 B`（`7.2%`）。
4. **`removedRequirementErrors` 扫描信噪比**：全量 556 个目录里仅 **24 个目录**含 `## REMOVED` 或 `## RENAMED` 节，去重后全史合计只有 **33 条 `REMOVED` + 7 条 `RENAMED FROM` = 40 条字符串**（按 capability 存储 `< 2 KB`）。
5. **实查确定的 6 处源码级耦合边界**：
   - **边界 1（上游 CLI `2.1.1`）**：`openspec validate --all --strict` 与 `openspec archive` 仅要求保留 `openspec/changes/archive/` 目录名本身，绝不扫里面旧目录。
   - **边界 2（`STATUS.md` 双向门禁与催更链）**：[archive-status.ts](../../../checks/gates/archive-status.ts#L55-L120) 强制 `## Process-only archive` 与在盘无 spec 目录逐一对齐、校验文中所有 `` `YYYY-MM-DD-...` `` 在盘存在且核对 20 条 `Superseded or amended` `proposal.md` banner；[openspec/config.yaml](../../../openspec/config.yaml#L96) 与 [archive-change.ts](../../../tools/openspec/archive-change.ts#L250-L256) 配合在每次收尾强逼更新。
   - **边界 3（隐藏暗坑 `resolveChange()` 与 `changeFacts()`）**：[lib.ts](../../../checks/gates/lib.ts#L128-L146) 的 `resolveChange` 被 7 处门禁/工具调用，目前只扫磁盘目录；[card.ts](../../../tools/backlog/card.ts#L416-L470) 的 `changeFacts` 还会读取盘上 `.openspec.yaml` / `proposal.md` / `tasks.md` / `specs/`。老目录出树必须由 GC 拦截未结卡引用 + `ledger.json` 元数据回退双保险接住。
   - **边界 4（全史退役条款防回潮）**：[openspec.ts](../../../checks/gates/openspec.ts#L1752-L1795) 的 `removedRequirementErrors` 全量读盘；收敛为读 `ledger.json` 的 40 条 capability-scoped tombstone + 热窗盘面。
   - **边界 5（索引与重定向校验）**：[archive-index.ts](../../../tools/openspec/archive-index.ts#L69-L106) 重建 `INDEX.md`；[surface.ts](../../../checks/gates/surface.ts#L152) 的 `FROZEN_ROOTS` 在老目录出树后会因仅被老变更提过的退役路径触发 warning，在 CI `--strict-warnings` 下直接阻断变红。
   - **边界 6（活文档引用与 Tag 约束）**：非归档 Markdown 仅剩 [bug-fix.md](../../../openspec/methods/bug-fix.md#L472-L476) 尾部 2 条具体提案相对链接；`openspec/rejected/` 中 118 处 `Origin:` 均为纯文本 ID；[release.ts](../../../checks/gates/release.ts#L10-L56) 严格校验无 `v` 前缀发版 Tag。
6. **上游 OpenSpec 原生边界核验（`v2.1.1 → v2.4.0` 防困惑事实）**：
   - 上游 CLI 对 `openspec/changes/archive/` 的枚举条件是 `entry.isDirectory() && !entry.name.startsWith('.')`，因此顶层普通文件（`STATUS.md`、`INDEX.md`、`ledger.json`）会被 100% 忽略，而任意 `_cold/` / `YYYY-MM/` 子目录都会被直接当成 archived change 误扫（打爆 `list --archived` / `validate --archived` / shell 补全）；
   - 上游 `#2052` 要求 `openspec/changes/archive/` 目录自身不得为 symlink；
   - 上游 `#2277` 原生重名检查只看工作树盘面，看不见已出树历史，需在 [new-change.ts](../../../tools/openspec/new-change.ts#L151-L155) 与 [archive-change.ts](../../../tools/openspec/archive-change.ts#L161-L193) 补对 `ledger.json#prunedChanges` 的碰撞拦截；
   - `.openspec.yaml` 严禁增加非 `x-` 键（`--strict` 必红）；`config.yaml` 的 `context:`（`50 KB` 硬上限，在 `v2.4.0 presets extract` 后仍留在项目本地）须给 Agent 极简指路以防把缺盘误判为丢史，而 `operations.archive.guidance` 列表含 `: ` 时须整条双引号包裹（`#1984`）；本仓当前钉在 `2.1.1`，不得提前写入 `v2.3.0+ lifecycle:` 键。

## 已拍板决策

Owner 于 `2026-12-13` 对 `O1–O5` 终定拍板（详见 [openspec-archive.md](../../research/2026-12-13-archive-lifecycle-and-metabolism/openspec-archive.md)）：

1. **O1（热窗口径）**：工作树常驻**最新 `50` 个**归档变更（`--keep 50`）+ 发版顺手切分 + `openspec` 门禁在 `> 100` 目录时发出软容量提示。既对抗 `73.2% <= 30d` 密度，又把 40 个早期 `v1` 目录一次干净请出热树。
2. **O2（`STATUS.md` 瘦身）**：彻底取消 `## Process-only archive` 整节及 [archive-status.ts](../../../checks/gates/archive-status.ts#L90-L101) 强制列举门禁，同步更新 [openspec/config.yaml](../../../openspec/config.yaml#L96)，将 `STATUS.md` 从 `126 KiB` 压至 `~9 KiB`。
3. **O3（11 条 `Load-bearing history`）**：统一出树（**不设 `pinned` 物理白名单例外**），在 `STATUS.md` 保留该 11 条清单与契约说明并通过 `dirSet ∪ ledgerSet` 校验其存在性，配合 `pnpm openspec:history <id>` 一秒读取原文。
4. **O4（40 条退役名称）**：按 capability 固化进 `ledger.json` 的 `retiredRequirements`（`< 2 KB`），保持 `removedRequirementErrors` 100% 防回潮零降级。
5. **O5（Git 冷存锚点）**：`ledger.json` 的 `epochs[]` 记录切分前主干父提交 **`parentSha`**（**零新增 Git Tag**，发版时切分可选附记既有发版 Tag），共享 packfile 且对 `--depth=1` 浅克隆 100% 零依赖。

## 下一步

按单一原子变更 `openspec-archive-metabolism` 内的 3 个有序实施切片推进：

1. **Slice 1（瘦身、账本地基与 6 处解耦，暂不删除目录）**：
   - 定义 `openspec/changes/archive/<ledger>.json`（`ledger.json` schema v1）解析/校验与 `prunedChanges` 只增不减单调守卫；
   - 修改 `checks/gates/archive-status.ts`（取消 `Process-only archive` 校验、`dirSet ∪ ledgerSet`、`proposal.md` banner 仅验热窗在盘目录）并同步瘦身 `openspec/changes/archive/STATUS.md`（126 KiB → ~9 KiB）；
   - 升级 `checks/gates/lib.ts`（`resolveChange`）、`tools/backlog/card.ts`（`changeFacts`）、`checks/gates/openspec.ts`（`removedRequirementErrors`）、`tools/openspec/archive-index.ts`（热窗主表 + `## Sealed epochs`）与 `checks/gates/surface.ts`（合并 `coveredRedirects`）；
   - 在 [new-change.ts](../../../tools/openspec/new-change.ts) 与 [archive-change.ts](../../../tools/openspec/archive-change.ts) 增加针对 `ledger.json#prunedChanges` 的已出树重名/碰撞拦截；
   - 解耦 `openspec/methods/bug-fix.md#L472-L476` 2 条相对链接，并补齐单调性、tombstone 等价、`--strict-warnings` 零告警、重名碰撞拦截与回退单测。
2. **Slice 2（确定性 GC、L2 查档探针与容量提示）**：
   - 新增 `tools/openspec/<gc>.ts`（`pnpm openspec:gc`，`operate` 面，支持 `--dry-run` 默认 / `--apply`、`--keep 50`、`--release-tag`），内建 5 道 Fail-closed 守卫（活跃变更与活跃 `_backlog` 卡引用拦截、活文档断链拦截、`auditArchive`/`statusAuditErrors`/`removedRequirementErrors` 全绿预检、先固化账本再 `git rm -r` + 重建 `INDEX.md`、重复运行幂等并确保 `openspec/changes/archive/` 保持真实目录非 symlink）；
   - 新增 `probes/analyze/<openspec-history>.ts`（`pnpm openspec:history <id>`，`show` 面）；
   - 在 `openspec` gate 增加归档目录 `> 100` 软容量提示。
3. **Slice 3（首轮切分落盘与 `openspec/` 文档同步）**：
   - 执行 `pnpm openspec:gc --apply` 将工作树从 `556` 目录 / `2,649` 文件切分至最新 `50` 目录 / `~250` 文件，`INDEX.md` 同步从 `167 KiB` 降至 `~18 KiB`；
   - 同步更新 `openspec/AGENTS.md`（严守 [process.ts](../../../checks/gates/process.ts#L127-L130) `60` 非空行预算）、`openspec/config.yaml`（在 `context:` 增加 2–3 行 ~250 B `[外置]` 热窗指路，并在双引号包裹的 `operations.archive.guidance` 移除 `process-only` 提示）、`openspec/changes/archive/README.md`、`docs/engineering/surfaces.md` 与 `openspec/triggers.md` `T-033`；
   - 全量跑通 `openspec validate --all --strict`、**`openspec validate --archived`**、**`openspec list --archived --json`**、`pnpm openspec:check`、`pnpm verify --strict-warnings` 与 `pnpm test:checks`。

## 方案与取舍

### 定版架构：三层物理渐进披露（L0 / L1 / L2，严守“不破坏 OpenSpec 原始思路”）

- **原生契合原则**：所有代谢逻辑均作为仓内外置 `[外置]` 能力附着于顶层单一普通文件，绝不向 `.openspec.yaml` 写入非 `x-` 键、绝不往 `archive/` 塞入非变更子目录、始终保持 `openspec/changes/archive/` 为真实非 symlink 目录；在 `openspec/config.yaml` 的 `context:` 写 2–3 行极简说明以防 Agent 困惑（同时天然兼容 `v2.4.0` `presets extract` 本地保留 `context:`、`store` 整树外迁，以及未来升级 `>= 2.3.0` 后可选用 `change.archive.completed (mode: suggest)` 挂接提醒）。

- **L0（工作树热面）**：保留 `openspec/changes/archive/` 目录壳兼容 `@fission-ai/openspec`，工作树仅常驻最新 **50 个**归档变更（`~250` 文件），顺带令全部 40 个早期 `v1` 目录退场；四象限宪法（`openspec/specs/`、`rejected/`、`policies/`、`schemas/bizsim/`、`CAPABILITIES.md`）零改动。
- **L1（归档顶层三件套，常驻 `< 65 KB`，`--depth=1` 浅克隆零依赖）**：
  - `openspec/changes/archive/STATUS.md`（`~9 KB`）：保留高价值人工地图（`Run-schema eras`、`Superseded or amended`、`11` 条 `Load-bearing history`、`Current-spec debt`）；
  - `openspec/changes/archive/INDEX.md`（`~18 KB`）：严守 `R-056` 仅由 `pnpm openspec:index` 生成，主表覆热窗变更，尾部附生成的 `## Sealed epochs` 汇总表；
  - `openspec/changes/archive/<ledger>.json`（`ledger.json` schema v1，`~35 KB`）：
    - `schema`: `1`
    - `epochs[]`: `{ id, date, parentSha, releaseTag?, fromDate, toDate, count }`（锚定切分前主干父提交 SHA，零新增 Git Tag）；
    - `retiredRequirements`: 按 capability 存全部历史 `removed` / `renamedFrom`（`< 2 KB`）；
    - `coveredRedirects`: 被出树变更命中过的退休路径去重集（供 `surface.ts` 取并集）；
    - `prunedChanges`: 以目录名为键存 `{ epoch, class, skipSpecs, hasDelta, guarded }`（支撑 `resolveChange` / `changeFacts` / `archive-status`，带只增不减单调守卫）。
- **L2（Git 对象库按需直达）**：`pnpm openspec:history <id>` 查 `ledger.json` 定位 `parentSha` 后执行 `git show <parentSha>:openspec/changes/archive/<dir>/<file>` 还原任意历史原文；日常门禁与测试 100% 不调 `git show`。

### 被否决的备选方案

1. **否决纯 30 天时间窗**：实测 `73.2%（407/556）` 归档落在近 30 天，按天切分切不动。
2. **否决工作树内建 `_cold/` 或 `YYYY-MM/` 子目录**：违背 [repo-hygiene.md](../../../docs/engineering/repo-hygiene.md) 控制贡献者工作树体积的原则，挡不住 IDE/GitHub/`git ls-files`，且**已被上游 OpenSpec 源码直接证伪**——`list.ts`、`validate.ts`、`item-discovery.ts` 会把 `archive/` 下任何非点号子目录当成 archived change 强行扫描与检查 `tasks.md`，直接打爆 `openspec list --archived` 与 `validate --archived`。
3. **否决树内仅删 `specs/**` delta**：只砍掉 `10.9%` 字节且违背 `R-050`。
4. **否决为 11 条 `Load-bearing` 设物理 `pinned` 白名单**：防止工作树形成越滚越大的例外口子，同时清空 `v1` 历史遗留；`STATUS.md` 原文已允许只要保持可发现即可重标或移出。
5. **否决额外建冷存 Tag 或 Orphan 分支**：冲突或污染 [release.ts](../../../checks/gates/release.ts#L10-L56) `VERSION_TAG` 规则，且 Orphan 分支削弱主干 packfile delta 压缩。

### 禁区排查（[openspec/rejected/repo.md](../../../openspec/rejected/repo.md)）

- **R-047**（禁止平行决策账本 / `notes/`）：`ledger.json` 与 `INDEX.md` 仅为机读冷存元数据/生成索引，不构成第二决策账本；`STATUS.md` 只缩不增，活契约仍只住四象限。
- **R-048**（保持 `openspec/specs/` 语义纯度）：不向主 `specs/` 写入任何归档治理规则，且 40 条退役名称精确守住防回潮边界。
- **R-049**（不按文件/层拆碎 change）：`STATUS.md` 瘦身、6 处门禁/工具解耦、`openspec:gc`/`openspec:history` 与首轮切分合并为单一原子治理变更 `openspec-archive-metabolism`。
- **R-050**（不原地重写冻结历史）：不篡改或树内截断旧变更正文；原样留存主干父提交历史并从工作树 `git rm`。
- **R-051**（严格区分 judge / show / operate）：`openspec:gc` 归 `tools/openspec/`（`operate`），`openspec:history` 归 `probes/analyze/`（`show`），`archive-status` / `openspec` / `surface` 校验归 `checks/gates/`（`judge`），同步登记 [surfaces.md](../../../docs/engineering/surfaces.md)。
- **R-053**（不引入陈旧缓存、不放松基线）：`ledger.json` 承载确定性已密封事实与只增不减 `prunedChanges` 守卫，零跳过缓存、零放松门禁。
- **R-056**（禁止手改生成的 `INDEX.md`）：`INDEX.md` 仍只由 `pnpm openspec:index` 生成，仅范围收拢至热窗 + 生成 `## Sealed epochs` 表。
- **T-033**：本卡与 [2026-12-13-backlog-archive-metabolism](2026-12-13-backlog-archive-metabolism.md) 分别落地 `openspec/triggers.md` `T-033` 涉及 OpenSpec 与 Backlog 的两个独立长期代谢机制。

## Change map
- change_count: 1
- changes: openspec-archive-metabolism
- carried_by: none
- why_this_many: 1 — 机读冷账本 schema、STATUS.md 瘦身、6 处门禁/工具解耦、GC/查档工具与首轮切分共享同一数据契约与单调守卫，必须作为单一原子治理变更（`skip_specs: true`，`seam: gate`）整体落地与验证。
- not_split_because: 遵循 R-049，不按文件或层拆成多份 change；Slice 1–3 为同一 change 内的有序实施与验证阶段。
- landing_order: `openspec-archive-metabolism`（Slice 1 瘦身与 6 处解耦 → Slice 2 `openspec:gc` / `openspec:history` 与容量提示 → Slice 3 首轮切分落盘与文档同步；触及 `checks/gates/` 与 `openspec/` 流程，需 `review: user` 或独立 `subagent` 复核）。

## 验收标准

- AC1（`STATUS.md` 瘦身与门禁解耦）：取消 `## Process-only archive` 强制列举后 `STATUS.md` 从 `126 KiB` 降至 `<= 15 KiB`；`archive-status` 对 `STATUS.md` 变更名采用 `dirSet ∪ ledgerSet` 校验并仅对在盘热窗检查 `proposal.md` banner；11 条 `Load-bearing` 可发现性完整保留。
- AC2（账本契约、单调性、重名防撞与全量等价）：`ledger.json` 具备 schema 校验与 `prunedChanges` 只增不减单调守卫（含回退必红负测试）；`removedRequirementErrors` 对 40 条历史 `REMOVED`/`RENAMED FROM` 保持 100% 防回潮等价（含回潮必红负测试）；`resolveChange` 与 `changeFacts` 对已出树变更可透明解析；`new-change.ts` 与 `archive-change.ts` 拒绝新建或归档与 `prunedChanges` 撞名的变更（含负测试）；`surface.ts` 合并 `coveredRedirects` 后在 `--strict-warnings` 下零假红。
- AC3（Fail-closed GC、目录完整性与幂等性）：`pnpm openspec:gc` 默认 `--dry-run` 不写盘；存在活跃 `openspec/changes/` 引用、活跃 `_backlog/{issues,bugs}/` 引用、非归档区相对断链或前置 `auditArchive`/`removedRequirementErrors` 异常时均拒绝出树并具名报告（含负测试）；`openspec/changes/archive/` 保持真实非 symlink 目录且无非变更子目录；`--apply` 重复运行幂等。
- AC4（按需还原与浅克隆独立）：`pnpm openspec:history <id>` 可从 `ledger.json#epochs[]` 记录的 `parentSha` 还原包括 11 条 `Load-bearing` 与 40 个 `v1` 变更在内的任意已出树原文；常规 `openspec validate --all --strict`、`pnpm openspec:check`、`pnpm verify` 与 `pnpm test:checks` 在浅历史下全部独立通过。
- AC5（`INDEX.md` 合规生成）：`openspec/changes/archive/INDEX.md` 严守 `R-056` 仅由 `pnpm openspec:index` 生成（`167 KiB → <= 30 KiB`），准确覆盖热窗变更与 `## Sealed epochs` 汇总表，无手改漂移。
- AC6（首轮切分实测、原生兼容实跑与文档同步）：完成 Slice 3 首轮切分后，`openspec/changes/archive/` 工作树目录从 `556`（`2,649` 文件）降至 `<= 50`（`<= 300` 文件）；`openspec/config.yaml` `context:` 已加入 `<= 400 B` `[外置]` 热窗指路且全文件保持 YAML 引号安全、远低于 `50 KB` 上限；`openspec/AGENTS.md`（严守 `<= 60` 非空行）、`openspec/changes/archive/README.md`、`openspec/methods/bug-fix.md`、`docs/engineering/surfaces.md` 与 `openspec/triggers.md` `T-033` 同步完成；`openspec validate --all --strict`、`openspec validate --archived`、`openspec list --archived --json`（确认不误认 `STATUS.md`/`INDEX.md`/`ledger.json`）、`pnpm verify --strict-warnings` 与 `pnpm test:checks` 全绿。

## 落地关联

- change: `openspec-archive-metabolism` (archived 2026-12-13)
