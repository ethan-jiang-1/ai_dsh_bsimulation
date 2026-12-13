---
topic: archive-lifecycle-and-metabolism
intent: 独立研究 OpenSpec 归档（openspec/changes/archive/）的本质定位、上游社区动向、本仓专属耦合、自动化代谢方案与待定决策点
---

# 专题 1：OpenSpec Archive（`openspec/changes/archive/`）的生命周期与自动化代谢

本文只讨论 **OpenSpec Archive**（`openspec/changes/archive/`），与通用仓库过程池 `_backlog/_archive/` 完全解耦（后者见 [backlog-archive.md](backlog-archive.md)）。承接议题：[2026-12-13-frozen-archive-rescan-cost](../../issues/2026-12-13-frozen-archive-rescan-cost.md) 与 [T-033](../../../openspec/triggers.md)。

## 一、问题边界：这是 OpenSpec 专属问题

只有接入了 OpenSpec 规范驱动工作流（SDD）的仓库才会有 `openspec/changes/archive/`，它的约束、数据结构和演进方式都和普通 issue/bug 追踪池完全不同：

1. **受上游协议约束**：本仓使用 `@fission-ai/openspec`（`package.json` 锁在 `2.1.1`），`openspec archive`、`openspec validate --all --strict` 对目录名 `archive` 存在硬约定（详见 [基线记录](2026-12-13-archive-anatomy-and-coupling-baseline.md)）。
2. **与四象限契约紧耦合**：它不是孤立的过程笔记，而是与本仓权威四象限（`specs/`、`rejected/`、`triggers.md`、`policies/` + `CHARTER.md`）构成一对「快照 vs 过程日志」关系。

### Event Sourcing 视角：四象限是 Snapshot，`changes/archive/` 是 WAL

- **权威现行快照（Snapshot / Read Model）**：
  - [openspec/specs/](../../../openspec/specs)：当前外部可观察行为（`17` 文件 / `163 KB`）；
  - [openspec/rejected/](../../../openspec/rejected/README.md)：已证伪路线与禁区（`R-NNN`）；
  - [openspec/triggers.md](../../../openspec/triggers.md)：带可观察触发条件的推迟决策（`T-NNN`）；
  - [openspec/policies/](../../../openspec/policies) 与 [CHARTER.md](../../../CHARTER.md)：跨切规则与治理不变量。
- **契约演进日志（WAL）**：`openspec/changes/archive/`（`556` 个变更目录 / `2,649` 文件 / `~7.2 MB` 逻辑体积 / `13 MB` 磁盘占用；顶层 [INDEX.md](../../../openspec/changes/archive/INDEX.md) `167 KiB`、[STATUS.md](../../../openspec/changes/archive/STATUS.md) `126 KiB`）。

**实测反证“只删 delta”不够**（见 [基线记录](2026-12-13-archive-anatomy-and-coupling-baseline.md)）：
- 归档内的 `specs/**` delta 文件（`424` 文件 / `755 KB`）体积已是活 `openspec/specs/`（`163 KB`）的 **4.6×**，但它只占 `openspec/changes/archive/` 目录内文件数的 **16.0%**、逻辑字节的 **10.9%**；
- 真正占 **88.3%** 体积的是每个变更都要留的三件套：`proposal.md`（`2,471 KB` / `35.8%`）+ `design.md`（`1,883 KB` / `27.3%`）+ `tasks.md`（`1,739 KB` / `25.2%`）；
- 而且 **39.4%（219/556）** 是无 `specs/` delta 的 process-only 变更，却带着一模一样的四文件目录骨架。

因此，如果只清理 delta 文件而不治理整目录留存，膨胀曲线几乎不会变平。

## 二、OpenSpec 社区与同类 SDD 生态的思考

### 1. `Fission-AI/OpenSpec` 上游与社区动向

- **官方现状**：OpenSpec 默认把 `openspec/changes/archive/` 当作**无限追加的审计日志**，明确建议不要将其加入 `.gitignore`（确保协作者和 AI 共享历史上下文）。**截至目前，上游 CLI 没有内建的归档自动裁剪或冷存代谢机制。**
- **社区已经暴露的核心争论**：
  - **`Fission-AI/OpenSpec #1985`**（*Archived delta files duplicate spec content that git history already stores*）：指出归档变更内的 `specs/` delta 重复保存了早已合入主 spec 且存在于 Git 历史的内容，几轮迭代后体积就会膨胀为主 spec 的数倍，还容易误导贡献者和工具。讨论的三条出路是：① 全量留存；② **归档时裁剪 delta specs**（只留 `proposal`/`design`/`tasks` 记意图）；③ 团队定期手工 squash/prune。
  - **`Fission-AI/OpenSpec #1968`**（*Exploration: OpenSpec without archive*）：在探索是否可以彻底去掉长期留存的 `archive/` 步骤，让规格随分支合并直接演进，把过程记录完全交还给 Git commit / PR 历史。
  - **`Fission-AI/OpenSpec #837` & `#955`**：聚焦「生成的 spec/变更文档是否该推远端」以及「AI 在 explore 阶段绝不能读取全部历史 archive」，共识是历史归档必须与日常 AI 上下文强隔离。
  - **v2.3.0+ Lifecycle Actions（`#682` / `#704`）**：上游没有强行规定一种清理策略，而是在 `config.yaml` 中开放 archive 前后生命周期钩子，把“归档后如何裁剪、外迁或同步”交给各项目自治。

### 2. 同类 SDD 社区的共性判断

- **Thoughtworks / Martin Fowler（Birgitta Böckeler 对 SDD 的分析）**：专门警示 **AI-Driven Documentation Sprawl（AI 驱动的文档膨胀）**——AI 让生成结构化提案和任务书的边际成本接近零，如果不建代谢和收敛约束，过程文档体量很快会反噬代码库本身与人工评审。
- **GitHub Spec-Kit 社区实践**：倾向 **Roll-up 进活记忆 + 清理已完成变更目录**，把历史演进过程交给 Git commit/PR，而不是把几百个旧变更目录永久堆在当前工作树里。

## 三、本仓 OpenSpec Archive 专属耦合清单

实测本仓中真正依赖 `openspec/changes/archive/` 留在工作树里的点（详细文件坐标见 [基线记录](2026-12-13-archive-anatomy-and-coupling-baseline.md)）：

1. **上游 CLI 目录协议（不可改名）**：`openspec/changes/archive` 是上游保留目录名。此前试验改名为 `archive.off` 会立即被 `openspec validate --all --strict` 当成一条待校验的 active change 报错。所以任何代谢方案都**必须保留 `openspec/changes/archive/` 目录入口本身**（即使里面只留热窗或顶层索引）。
2. **`STATUS.md` 强制流水账膨胀（[archive-status.ts](../../../checks/gates/archive-status.ts#L55-L120)）**：要求 `openspec/changes/archive/STATUS.md` 里的 `Process-only archive` 小节必须列出**每一个**无 spec delta 的归档目录（目前 219 条且仍在单调增长），同时要求 `Superseded or amended` 表与原目录下 `proposal.md` 的 banner 双向匹配。这是 `STATUS.md` 涨到 **126 KiB**（远超单次读取截断线）的直接原因。
3. **`openspec` 门禁全量扫归档（[openspec.ts](../../../checks/gates/openspec.ts#L1752-L1795) & [L1942-L1954](../../../checks/gates/openspec.ts#L1942-L1954)）**：每次跑 `auditArchive`（检查任务框与 Delivery Record）、`removedRequirementErrors`（拿着全部历史 delta 里的 `REMOVED` / `RENAMED` 去主 `specs/` 核对有没有回潮）、`archiveIndexErrors`、`statusAuditErrors`。
4. **机器生成 `INDEX.md`（[archive-index.ts](../../../tools/openspec/archive-index.ts#L69-L100) & `R-056`）**：每次 `openspec:archive` 重读全部归档目录的 `proposal.md` + `specs/**` 并覆盖生成 **167 KiB** 的 `INDEX.md`。
5. **重定向账本扫描（[surface.ts](../../../checks/gates/surface.ts#L147) & [L513-L565](../../../checks/gates/surface.ts#L513-L565)）**：`FROZEN_ROOTS` 把 `openspec/changes/archive` 列为冻结语料之一；若两个冻结根下都没有 `.md` 文件会直接报门禁错，且会依据冻结文档里的旧路径 token 校验 `docs/reference/surface-redirects.md`。
6. **活文档真实引用极少**：产品包 `packages/bizsim-pack/` **0 引用**；非归档 Markdown 仅 **6 条**链接（4 条指向顶层 `STATUS.md`/`INDEX.md`，2 条位于 [bug-fix.md](../../../openspec/methods/bug-fix.md) 作为变更 `proposal.md` 示例）；`openspec/rejected/` 中的 **118 处** `Origin:` 变更号是纯反引号文本 ID，不要求工作树保留目录。

## 四、OpenSpec Archive 候选方案对比

| 维度 | 方案 A：仅门禁水位线脱钩 | 方案 B：树内删 delta / 压扁单文件 | 方案 C（主推）：保留目录与热窗 + 按版本/时间自动切出工作树 | 方案 D：直接 `git rm` 无锚点 / 独立仓 |
|---|---|---|---|---|
| **做法** | 不删目录；设定密封水位线，门禁只扫水位线之后 | 对应 OpenSpec `#1985` ②：归档时删 `specs/` delta，或把目录合并成单文件摘要 | 保留 `openspec/changes/archive/`；工作树只留近期热窗；超期 Epoch 预检后打只读 Git Tag + 记 1 行 Epoch 锚点再 `git rm` 出树 | 不留 Tag/索引直接 `git rm`；或整套搬进独立归档仓 |
| **体积与文件数效果** | **仍 $O(N)$ 无限膨胀** | 删 delta 仅减 **10.9%** 字节；压单文件仍按年累计数千条 | **$O(W)$ 有界恒定**（工作树只保热窗，例如近 30 天或当前 minor 版） | 工作树同样恒定 |
| **与 `R-050` 兼容性** | 兼容 | **冲突**（改写/删减已冻结归档目录内容） | **完全兼容**（热窗内只读；冷史整棵原样封入 Tag，零改写） | 无锚点丢失 $O(1)$ 查档入口；独立仓割裂提交 |
| **与上游 CLI 兼容性** | 完全兼容 | 删 delta 可能破坏 `openspec validate --archived` 或工具预期 | **完全兼容**（保留 `openspec/changes/archive/` 与热窗标准目录结构） | 目录空时需确认 CLI 不报错（已验证 `openspec/changes/archive/` 保留即可） |
| **对 AI / 贡献者干扰** | 高（数千个旧目录仍在工作树） | 中 | **极低**（工作树干爽、`STATUS.md`/`INDEX.md` 轻量化，冷史随时按需 `git show`） | 浅克隆或浏览器查历史困难 |

> **关键设计取舍——“切出工作树之后怎么找历史？”**：
> 从工作树 `git rm` 移除后，文件依然永久留在 Git 历史里。**区别只在于留不留确定性锚点**：如果完全不留锚点，未来查某条 `Origin:` 对应的 `design.md` 只能全仓库跑 `git log --all` 翻找，在 CI 浅克隆或 GitHub Web 上都不好定位；如果在每次切分出树前**顺手打一个轻量只读 Git Tag（如 `archive/openspec-YYYY-MM` 或绑版本 tag）并在极简清单记 1 行**，新增维护成本接近零，却把未来任意时间的考古拉回 $O(1)$ 的 `git show <tag>:<path>`。

### 方案 C 的配套解耦设计（仅限 OpenSpec 侧）

1. **瘦身 `STATUS.md` 契约**：停止强制在 `STATUS.md` 里为每个 process-only 归档追加一行流水账（当前 219 条流水行是最大噪音源）。`STATUS.md` 回归真正的高价值读取职责：**Run-schema eras 表 + Superseded/amended 权威纠偏表 + 当前热窗边界说明**。
2. **解耦 `removedRequirementErrors`**：已出树 Epoch 的 `REMOVED` / `RENAMED` 契约在切分前已完成校验；若仍需长期防回潮，可在切分时把已退役 Requirement 名称集合提取为一份轻量纯清单（每条仅一行名字，而非保留整个旧目录），`openspec.ts` 日常只查「该轻量清单 + 热窗目录」。
3. **热窗化 `INDEX.md`**：保持 `R-056`（仍由 `pnpm openspec:index` 唯一生成），但只索引当前热窗留在工作树里的变更目录；已出树历史归入对应的只读 Git Tag，体积永远锁定在几十 KB 以内。
4. **解除 `surface` 强耦合**：把已出树阶段涉及的重定向覆盖确认从“每次重扫全部历史 `.md`”转为在切分 Epoch 前跑一次 `surface` 检查，确认历史已覆盖后允许出树（不再因热窗变动报缺引用）。

## 五、OpenSpec Archive 待拍板的决策点（O1–O4）

1. **O1 — 热窗按什么维度切？**
   - *选项 1（按版本里程碑）*：跟随 pack minor 发版边界切分（例如每次发布新 minor 版本后，把上一版本周期及更早的归档统一封存出树）；天然契合 `T-033` 原文“release-boundary archive rollup”的思路。
   - *选项 2（按时间窗口）*：固定保留最近 `N` 天（如 30 天或 60 天）在工作树，超出按月批量切出。
   - *选项 3（按数量触发）*：不设固定天数，当工作树内 OpenSpec 归档超过设定阈值（如 150 个变更或 1,000 文件）时切分出最早一批。
2. **O2 — `STATUS.md` 要不要取消 process-only 全量列表？**
   - 如果同意取消 `archive-status.ts` 对 `Process-only archive` 的逐条强制列举，`STATUS.md` 可立刻瘦身并停止无界增长（由热窗 `INDEX.md` 与 Git Tag 承担全量查目）。
3. **O3 — `removedRequirementErrors` 的冷史防回潮怎么保留？**
   - *选项 A*：切分时既然已全绿，切分后不再保留历史 `REMOVED` 防回潮列表，仅检查热窗；
   - *选项 B*：切分时自动抽取一份去重后的“历史已移除 Requirement 名称清单”留作纯数据防回潮（几十行 JSON/文本即可替代上千个历史目录）。
4. **O4 — 出树后留不留 Git Tag + Epoch 锚点行？**
   - *选项 A（推荐）*：打轻量只读 Tag + 在 `openspec/changes/archive/` 留一行 Epoch 记录（如日期范围、变更数、Tag 名）后再 `git rm`；
   - *选项 B*：直接 `git rm` 不留 Tag 也不留清单，纯靠 `git log` 追溯。
