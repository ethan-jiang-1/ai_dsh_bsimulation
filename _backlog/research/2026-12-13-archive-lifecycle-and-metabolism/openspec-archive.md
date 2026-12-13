---
topic: archive-lifecycle-and-metabolism
intent: 独立深入研究 OpenSpec 归档（openspec/changes/archive/）的本质定位、本仓四项关键实测、开源 SDD 社区 7 大先例、Git 冷存工程权衡、本仓解耦与自动化蓝图
---

# 专题 1：OpenSpec Archive（`openspec/changes/archive/`）的生命周期与自动化代谢

本文只讨论 **OpenSpec Archive**（`openspec/changes/archive/`），与通用仓库过程池 `_backlog/_archive/` 完全解耦（后者见 [backlog-archive.md](backlog-archive.md)）。承接议题：[2026-12-13-frozen-archive-rescan-cost](../../issues/2026-12-13-frozen-archive-rescan-cost.md) 与 [T-033](../../../openspec/triggers.md)。

## 一、问题边界与本仓实测真相

只有接入了 OpenSpec 规范驱动工作流（SDD）的仓库才会拥有 `openspec/changes/archive/`。它受 `@fission-ai/openspec` CLI 目录约定与本仓四象限体系共同约束，属于**契约演进日志（WAL）与权威现行快照（Snapshot）之间的代谢问题**。

### Event Sourcing 视角

- **权威现行快照（Snapshot / Read Model）**：
  - [openspec/specs/](../../../openspec/specs)（当前外部可观察行为：`17` 文件 / `163 KB`）；
  - [openspec/rejected/](../../../openspec/rejected/README.md)（已证伪路线与禁区：`R-NNN`）；
  - [openspec/triggers.md](../../../openspec/triggers.md)（带可观察触发条件的推迟决策：`T-NNN`）；
  - [openspec/policies/](../../../openspec/policies) 与 [CHARTER.md](../../../CHARTER.md)（跨切规则与治理不变量）。
- **契约演进过程日志（WAL）**：`openspec/changes/archive/`（`556` 个变更目录 / `2,649` 跟踪文件 / `7.03 MB` 逻辑体积 / `13 MB` 磁盘占用；顶层 [INDEX.md](../../../openspec/changes/archive/INDEX.md) `167 KiB`、[STATUS.md](../../../openspec/changes/archive/STATUS.md) `126 KiB`）。

### 四项决定方案走向的实测真相（数据见 [基线记录](2026-12-13-archive-anatomy-and-coupling-baseline.md)）

1. **只删 delta 治不了本（反证 OpenSpec `#1985` 局部方案）**：归档内的 `specs/**` delta 文件（`424` 文件 / `755 KB`）体积已是活 `openspec/specs/`（`163 KB`）的 **4.6×**，但它只占归档变更目录文件数的 **16.0%**、逻辑字节的 **10.9%**。真正占 **88.3%** 体积的是每个变更留下的 `proposal.md`（`35.8%`）+ `design.md`（`27.3%`）+ `tasks.md`（`25.2%`），且 **39.4%（219/556）** 是根本没有 spec delta 的 process-only 变更。
2. **`STATUS.md` 的 92.8% 纯属强制流水账**：对 `STATUS.md`（`129,498 B`）逐节统计，`## Process-only archive` 独占 **120,176 B（92.8%，230 行）**，而真正高价值的 `Run-schema eras`、`Superseded or amended`、`Current-spec debt`、`Load-bearing history` 等合计仅 **9,322 B（7.2%）**。是门禁规则而不是历史密度本身撑爆了 `STATUS.md`。
3. **`removedRequirementErrors` 是极低信噪比全扫**：每次 `openspec:check` 遍历全量 556 个历史目录执行 `removedRequirementErrors`，但实际只有 **24 个目录**含 `## REMOVED` 或 `## RENAMED` 节，去重后全史一共只有 **33 条 `REMOVED` + 7 条 `RENAMED FROM` = 40 条字符串**。
4. **73.2% 的变更集中在近 30 天内**：`<= 14 天` 183 个、`<= 30 天` **407 个（73.2%，1,880 文件）**、`> 30 天` 149 个（766 文件）。这意味着在 AI 高速迭代节奏下，**纯“30 天自然日窗口”只能切走 26.8% 的体积**，必须结合**发版边界（Release Boundary）**或**数量封顶（Count Cap）**（同时注意到 `d92c2334` 已更新 [openspec/AGENTS.md](../../../openspec/AGENTS.md) 放宽纯维护 `0-change` 出口，从源头减缓 process-only 流入）。

---

## 二、开源社区与 SDD 生态的 7 个一手先例

过去一年，几乎所有采用 Spec-Driven Development 的开源框架在真实项目跑满数周后，都遇到了同一个“完工变更越积越多、反噬工作树与 AI 上下文”的问题，社区思考已经明显分流：

### 1. `Fission-AI/OpenSpec` 自己社区里的思考与局限

- **官方默认立场**：OpenSpec 将 `openspec/changes/archive/` 视为无限追加（append-only）的审计日志，明确建议**不要放进 `.gitignore`**（确保团队与 fresh clone 共享上下文）。截至目前，上游 CLI **尚无**内置 `prune` / `gc` / 冷归档切分机制。
- **社区暴露出的真实摩擦**：
  - **Issue `#1985`（*Archived delta files duplicate spec content that git history already stores*）**：公开指出归档变更内的 `specs/` delta 正文几个月后会膨胀成主 `specs/` 的数倍，重复存储已合并且 Git 历史已有的文本，还会诱使统计工具重复计数、误导新贡献者。讨论给出 3 条路径：① 全留；② 归档时删掉 delta 只留 `proposal`/`design`/`tasks`；③ 团队定期手工 prune/squash。
  - **Issue `#1968`（*Exploration: OpenSpec without archive*）与 `#1831`**：激进追问“是否根本不需要一个长期堆积在工作树里的 `archive/` 环节”，探索让 spec 随分支合并同步演化、把过程变更目录交还给 PR / Git commit 历史。
  - **Discussion `#1586`（Planning Residue）、`#1387`（并发漂移）、`#837` & `#955`（远端推送与 AI 上下文隔离）**：达成核心共识——AI 在 explore 阶段绝不应扫进历史 `archive/`（既浪费 token 又引发陈旧假设致幻）；Reddit / HN 上也有大量用户反馈公开仓库出现 **Lazy Archiving（勾完任务忘归档）** 与 **Specs Rot（最终只用提案/任务过程模板，放弃维护长期活 spec）**。
  - **上游工程化出口（v2.3.0+ `openspec lifecycle` / `#682`, `#704`）**：上游不替用户写死保留政策，而在 `config.yaml` 中开放了 pre/post-archive 生命周期钩子，把裁剪或外迁策略留给各仓库自己实现。

### 2. 横向 6 个 SDD 框架与工程界标杆

| 项目 / 思想源 | 具体机制与做法 | 对本仓 OpenSpec Archive 的核心启发 |
|---|---|---|
| **Spec Kitty**（`spec-kitty.ai`） | 把制品强切为永久的 **Constitution** 与单特性的 **Triad**（spec + plan + tasks），工作包到 `done` 合并后立即移出活跃上下文路径 | 名言：**“The Constitution Survives; The Triad Dies（宪法永存，施工三件套退场）”**。本仓的四象限正是 Constitution，556 个 archive 目录就是已完成任务的 Triad。 |
| **GSD**（`glittercowboy/get-shit-done`） | 提供标准命令 **`/gsd:complete-milestone`**：① 校验完成度与真实 git diff → ② 把阶段历史收拢进版本摘要文件（`MILESTONES.md` + `v{ver}-ROADMAP.md`）→ ③ **清空施工区 `.planning/phases/` 目录** → ④ 打带附注的 `git tag -a v[X.Y]` → ⑤ 为下一里程碑还原白纸工作区 | **最贴合本仓的直接蓝本**——把清理做成**“发版/里程碑清算仪式”**，用 Git Tag 锚定旧周期全树，再把上个周期的施工目录清出工作树。 |
| **GitHub Spec-Kit**（`github/spec-kit`） | 社区在 **`#314`、`#744`（请求 `/cleanup` / `/finalize`）、`#1857`（吐槽其为 "Token Eaters"）** 集中抱怨每个 feature 留下一大堆 md；演化出“合入主记忆后删单特性目录”或“把单特性 spec 视为 PR 级短命物”两种流派 | 验证了“一个变更一套目录”若无退场机制，在任何工具下都会演变成 Token Eater 与仓库噪声。 |
| **AWS Kiro**（`.kiro/specs/`）与 **Tessl** | Kiro 无官方归档按键，社区指南直接用 `rm -rf` 或手动迁走靠 Git 留史；Tessl 走 `Spec-as-Source`，只维护单一活 Spec 本身靠版本库追踪演变，不留历史任务目录 | 行业实际使用者早已用脚投票：工作树不该替 Git 当第二份历史存档盘。 |
| **Superpowers**（`obra/superpowers` `#729`） | 任务收尾时主动提示用户清理或归档本次生成的 `plans` / `specs`，不少团队干脆把过程规划目录 `.gitignore` | 提醒区分“给当前会话看的施工脚手架”与“值得长期入库进版本历史的契约”。 |
| **Thoughtworks / Martin Fowler**（Birgitta Böckeler） | 把 SDD 划为 `Spec-First` / `Spec-Anchored` / `Spec-As-Source`，警示 **AI-Driven Documentation Sprawl** | 行业共识已收敛到：**短命施工计划（Ephemeral Plans）随合并退场 + 活领域契约（Living Specs）与离散 ADR 长留**。 |

---

## 三、Git 冷存底层工程权衡（出树之后靠什么留痕？）

既然“出工作树 ≠ 丢历史”（文件一旦提交进 Git，历史对象就永远在仓库里），真正需要选型的是**出树时要不要留锚点、留哪种 Git 原语**。结合 Git 对象模型与浅克隆行为对比 4 种做法：

| 方案 | 对 `git clone` / `fetch` 握手的影响 | Packfile 压缩与空间开销 | 浅克隆（`--depth=1`）兼容性 | 日常查询体验 |
|---|---|---|---|---|
| **1. 复用既有发版 Tag（`0.6.2` 等）或少量里程碑 Tag（`refs/tags/*`）** | **零或极低**（本仓每发版原本就打 `0.5.x` / `0.6.x` tag，不额外炸出数百个 tag） | **极优**（与主干共享全部历史对象与 delta 压缩） | 浅克隆需额外 fetch tag 才可读冷树，但这仅在偶尔考古时发生 | 一行 `git show <tag>:<path>` $O(1)$ 直读，GitHub Web UI 原生可浏览 |
| **2. 自定义命名空间 `refs/archive/*`** | **零开销**（Git 默认 `clone`/`fetch` 根本不拉取也不握手自定义命名空间） | **极优**（共享 packfile 与 delta 压缩） | 同上，按需 `git fetch origin +refs/archive/...` 拉取 | 对脚本最干净，但 GitHub Web 界面与普通开发者默认看不到该 ref |
| **3. 独立 Orphan 分支**（`git checkout --orphan`） | 需单独同步第二条分支 | **较差**（脱离主干共同祖先会削弱跨历史树的 delta 压缩，增大 `.git` 与 `git gc` 负担） | 需单独 fetch 分支 | 心智负担大，**不推荐** |
| **4. 纯 `git rm` 不打 Tag（仅靠清单记切分前父 SHA）** | **绝对零开销**（零额外 ref） | **极优** | 需按 SHA 拉取（部分 Git 托管端对任意非 ref SHA fetch 受限） | 至少比全库 `git log --all` 翻坟快得多，但不如命名 Tag 抗 `gc` / 托管兼容好 |

**工程结论**：
本仓本来就有 `0.5.x` / `0.6.x` 的发版 Tag 节奏，**最自然、几乎零额外 ref 成本的方案是「复用发版 Tag（或每切分一个 Epoch 记一行提交 SHA + 对应发版 Tag）」**：既不制造 `refs/tags/` 爆炸，又保证任意时刻 `git show <tag>:openspec/changes/archive/<id>/design.md` $O(1)$ 确定性可读、且在 GitHub Web 上可点开。

---

## 四、本仓 OpenSpec Archive 专属耦合与 4 个最小解耦点

要把 GSD 式的“里程碑冷切分”安稳落进本仓，只需先拆掉以下 4 个耦合（细节坐标见 [基线记录](2026-12-13-archive-anatomy-and-coupling-baseline.md)）：

1. **保留 `openspec/changes/archive/` 目录壳兼容上游 CLI**：`@fission-ai/openspec` `2.1.1` 枚举 `openspec/changes/` 下所有子目录；`archive` 是其保留名，绝不改名，只减少里面滞留的子目录数量。
2. **彻底拆除 `STATUS.md` 的 92.8% 流水账，同时明确守住 11 条 `Load-bearing`**：
   - 修改 [archive-status.ts](../../../checks/gates/archive-status.ts#L55-L120)：取消对 `## Process-only archive` 逐条列举 219 个目录的强制门禁（直接砍掉 `120 KB`），也取消 `Superseded or amended` 表必须能在工作树读取原 `proposal.md` banner 的耦合；
   - `STATUS.md` 只保核心 **9 KB 高价值骨架**：`Run-schema eras`、`Superseded or amended`（仅要求表内名称合法、指向的现行替代者有效）、`Current-spec debt`，外加 **`## Load-bearing history — do not move`（lines 297–311 点名的 11 条承重历史变更）**；
   - **对这 11 条承重变更的两种透明处置**：要么允许把这 11 个目录作为“白名单常驻热区（Pin）”，要么出树时在 `Load-bearing` 段写明各自对应的 Git Tag 坐标与一句话核心契约，让它们既出树又不失可发现性。
3. **把 `removedRequirementErrors` 从“全扫 2,646 文件”收敛为“40 条 tombstone + 热窗”**：
   - 修改 [openspec.ts](../../../checks/gates/openspec.ts#L1752-L1795)：切分 Epoch 前先跑一次全量 `removedRequirementErrors` 并抽取该批次退役/重命名过的 Requirement 名称（全史至今才 40 条字符串！），沉淀进一份极简 `tombstones` 清单（或直接只对热窗校验，把已通过验证的旧批次视为密封）。这样既保持防回潮能力，又彻底消除历史目录常驻的理由。
4. **热窗化 `INDEX.md` 并解耦 `surface.ts`**：
   - 保持 `R-056`（[archive-index.ts](../../../tools/openspec/archive-index.ts#L69-L100) 仍由 `pnpm openspec:index` 生成，不手改），但 `INDEX.md` 只索引工作树内的热窗变更，另在 `openspec/changes/archive/` 维护极简 `Epoch` 记录表（每切分一期加 1 行：周期范围、包含变更数、对应 Tag / SHA）；
   - 解耦 [surface.ts](../../../checks/gates/surface.ts#L147) `FROZEN_ROOTS` 对 `openspec/changes/archive` 不可为空以及“靠冻结语料引用证明重定向表有效”的约束。

---

## 五、本仓 OpenSpec 自动化代谢蓝图（适配 GSD Milestone Reset）

因为实测 **73.2% 的 OpenSpec 归档都发生在最近 30 天内**，单纯按“30 天”切分切不动增量。推荐采用 **「发版边界优先 + 数量上限兜底」**：

1. **触发条件（机械化 `T-033` 的 OpenSpec 半边）**：
   - 主触发：每次发版（如 `0.6.x` → `0.7.0`）时，把上一周期或更早的已归档目录列为候选切分 Epoch；
   - 兜底触发：当 `openspec/changes/archive/` 超过硬阈值（例如 `> 200` 个变更目录或 `> 1,200` 文件）时在 `verify` 提示或允许手工/自动化执行切分（保留最近 `N` 个，如最近 `50–80` 个或最近 14 天内的热窗，保证日常回看顺手）。
2. **Fail-closed 预检守门**：
   - 确认候选集外无任何活跃 `openspec/changes/` 或未结卡指向它；
   - 确认所有非归档 Markdown 链接（除顶层索引外，当前仅 [bug-fix.md](../../../openspec/methods/bug-fix.md#L473-L475) 的 2 条示例）不因出树断链；
   - 确认候选集全量通过 `auditArchive` 与 `removedRequirementErrors`；确认候选集内的 `11` 条 `Load-bearing` 已做 Pin 或登记 Tag 坐标；确认待出树重定向路径已在 [surface-redirects.md](../../../docs/reference/surface-redirects.md) 登记。
3. **原子固化与出树**：
   - 抽取本 Epoch 的 `REMOVED`/`RENAMED` 名称并合并进轻量 tombstone 清单；
   - 写入 Epoch 清单一行（周期、数量、Tag/SHA）；
   - 确保已有发版 Tag（或新建轻量冷存 Tag）锁定当前树，随后 `git rm -r` 移出候选变更目录；
   - 运行 `pnpm openspec:index` 重建仅覆盖热窗的 `INDEX.md`（从 167 KiB 降至十几 KiB），同步裁剪 `STATUS.md`；
   - 跑全套 `pnpm openspec:check` 与 `pnpm verify` 自证全绿。
4. **按需查档**：配套一条只读命令（如输入 change id，先查工作树热窗，未命中则查 Epoch 表定位对应 Git Tag，通过 `git show` 直接打印 `proposal.md` / `design.md`）。

---

## 六、OpenSpec Archive 待拍板的决策点（O1–O5）

1. **O1 — 热窗切分口径怎么定？**
   - *选项 1（发版边界 + 数量上限兜底，推荐）*：常规随发版切上一期；若同版本内变更爆量（如超过 200 目录），允许提前把早期批次滚出，工作树始终保留最近 50–80 个变更或近 14 天热窗。
   - *选项 2（纯时间窗口，如 14 天或 30 天）*：注意按当前 30 天实测只会切掉 26.8%（149/556），14 天可切掉 67.1%（373/556）。
2. **O2 — `STATUS.md` 要不要正式取消 `## Process-only archive` 全量手写行门禁？**
   - 取消后 `STATUS.md` 体积立减 **92.8%**（129 KB → ~9 KB），且不再每次维护几百行流水账。
3. **O3 — `STATUS.md` 点名的 11 条 `Load-bearing history — do not move` 怎么处理？**
   - *选项 A（Tag 锚定出树）*：目录出树，在 `STATUS.md` 该段落保留一行精炼说明 + 对应 Git Tag，保证“可发现性”不丢；
   - *选项 B（物理 Pin 留树）*：把这 11 个目录加进 `pinned` 白名单永不出树（体积仅 ~150 KB），其余 545 个目录正常代谢。
4. **O4 — `removedRequirementErrors` 的那 40 条历史退役名称怎么处置？**
   - *选项 A*：切分时抽取去重名称写入轻量 tombstone 清单长期守护防回潮；
   - *选项 B*：切分前已校验主 spec 不含这 40 条，出树后不再保留清单，日常只校验热窗。
5. **O5 — 冷史 Git 锚点选哪一种？**
   - *选项 A（推荐）*：复用发版 Tag（或低频 Epoch Tag）+ Epoch 清单记 1 行；
   - *选项 B*：写入独立自定义引用命名空间（对日常 clone/fetch 零握手污染）；
   - *选项 C*：不打任何新 Tag，仅在 Epoch 清单记切分前提交 SHA 后直接 `git rm`。
