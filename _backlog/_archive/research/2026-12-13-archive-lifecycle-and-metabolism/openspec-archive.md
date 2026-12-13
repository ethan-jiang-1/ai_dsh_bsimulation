---
topic: archive-lifecycle-and-metabolism
intent: 独立深入研究 OpenSpec 归档（openspec/changes/archive/）的本质定位、本仓四项关键实测、开源 SDD 社区 7 大先例、OpenSpec v2.1.1–v2.4.0 原生兼容性与防困惑审计、6 处源码级解耦及 Owner 定版 L0/L1/L2 自动化代谢方案
---

# 专题 1：OpenSpec Archive（`openspec/changes/archive/`）的生命周期与自动化代谢

本文只讨论 **OpenSpec Archive**（`openspec/changes/archive/`），与通用仓库过程池 `_backlog/_archive/` 完全解耦（后者见 [backlog-archive.md](backlog-archive.md)）。承接议题：[2026-12-13-frozen-archive-rescan-cost](../../issues/2026-12-13-frozen-archive-rescan-cost.md) 与 [T-033](../../../../openspec/triggers.md)。

## 一、问题边界与本仓实测真相

只有接入了 OpenSpec 规范驱动工作流（SDD）的仓库才会拥有 `openspec/changes/archive/`。它受 `@fission-ai/openspec` CLI 目录约定与本仓四象限体系共同约束，属于**契约演进日志（WAL）与权威现行快照（Snapshot）之间的代谢问题**。

### Event Sourcing 视角

- **权威现行快照（Snapshot / Read Model）**：
  - [openspec/specs/](../../../../openspec/specs)（当前外部可观察行为：`17` 文件 / `163 KB`）；
  - [openspec/rejected/](../../../../openspec/rejected/README.md)（已证伪路线与禁区：`R-NNN`）；
  - [openspec/triggers.md](../../../../openspec/triggers.md)（带可观察触发条件的推迟决策：`T-NNN`）；
  - [openspec/policies/](../../../../openspec/policies) 与 [CHARTER.md](../../../../CHARTER.md)（跨切规则与治理不变量）。
- **契约演进过程日志（WAL）**：`openspec/changes/archive/`（`556` 个变更目录 / `2,649` 跟踪文件 / `7.03 MB` 逻辑体积 / `13 MB` 磁盘占用；顶层 [INDEX.md](../../../../openspec/changes/archive/INDEX.md) `167 KiB`、[STATUS.md](../../../../openspec/changes/archive/STATUS.md) `126 KiB`）。

### 四项决定方案走向的实测真相（数据见 [基线记录](2026-12-13-archive-anatomy-and-coupling-baseline.md)）

1. **只删 delta 治不了本（反证 OpenSpec `#1985` 局部方案）**：归档内的 `specs/**` delta 文件（`424` 文件 / `755 KB`）体积已是活 `openspec/specs/`（`163 KB`）的 **4.6×**，但它只占归档变更目录文件数的 **16.0%**、逻辑字节的 **10.9%**。真正占 **88.3%** 体积的是每个变更留下的 `proposal.md`（`35.8%`）+ `design.md`（`27.3%`）+ `tasks.md`（`25.2%`），且 **39.4%（219/556）** 是根本没有 spec delta 的 process-only 变更。
2. **`STATUS.md` 的 92.8% 纯属强制流水账**：对 `STATUS.md`（`129,498 B`）逐节统计，`## Process-only archive` 独占 **120,176 B（92.8%，230 行）**，而真正高价值的 `Run-schema eras`、`Superseded or amended`、`Current-spec debt`、`Load-bearing history` 等合计仅 **9,322 B（7.2%）**。是门禁规则而不是历史密度本身撑爆了 `STATUS.md`。
3. **`removedRequirementErrors` 是极低信噪比全扫**：每次 `openspec:check` 遍历全量 556 个历史目录执行 `removedRequirementErrors`，但实际只有 **24 个目录**含 `## REMOVED` 或 `## RENAMED` 节，去重后全史一共只有 **33 条 `REMOVED` + 7 条 `RENAMED FROM` = 40 条字符串**。
4. **73.2% 的变更集中在近 30 天内**：`<= 14 天` 183 个、`<= 30 天` **407 个（73.2%，1,880 文件）**、`> 30 天` 149 个（766 文件）。这意味着在 AI 高速迭代节奏下，**纯“30 天自然日窗口”只能切走 26.8% 的体积**，必须结合**发版边界（Release Boundary）**或**数量封顶（Count Cap）**（同时注意到 `d92c2334` 已更新 [openspec/AGENTS.md](../../../../openspec/AGENTS.md) 放宽纯维护 `0-change` 出口，从源头减缓 process-only 流入）。

---

## 二、开源社区与 SDD 生态的 7 个一手先例

过去一年，几乎所有采用 Spec-Driven Development 的开源框架在真实项目跑满数周后，都遇到了同一个“完工变更越积越多、反噬工作树与 AI 上下文”的问题，社区思考已经明显分流：

### 1. `Fission-AI/OpenSpec` 自己社区里的思考与局限

- **官方默认立场**：OpenSpec 将 `openspec/changes/archive/` 视为无限追加（append-only）的审计日志，明确建议**不要放进 `.gitignore`**（确保团队与 fresh clone 共享上下文）。截至目前，上游 CLI **尚无**内置 `prune` / `gc` / 冷归档切分机制。
- **社区暴露出的真实摩擦**：
  - **Issue `#1985`（*Archived delta files duplicate spec content that git history already stores*）**：公开指出归档变更内的 `specs/` delta 正文几个月后会膨胀成主 `specs/` 的数倍，重复存储已合并且 Git 历史已有的文本，还会诱使统计工具重复计数、误导新贡献者。讨论给出 3 条路径：① 全留；② 归档时删掉 delta 只留 `proposal`/`design`/`tasks`；③ 团队定期手工 prune/squash。
  - **Issue `#1968`（*Exploration: OpenSpec without archive*）与 `#1831`**：激进追问“是否根本不需要一个长期堆积在工作树里的 `archive/` 环节”，探索让 spec 随分支合并同步演化、把过程变更目录交还给 PR / Git commit 历史。
  - **Discussion `#1586`（Planning Residue）、`#1387`（并发漂移）、`#837` & `#955`（远端推送与 AI 上下文隔离）**：达成核心共识——AI 在 explore 阶段绝不应扫进历史 `archive/`（既浪费 token 又引发陈旧假设致幻）；Reddit / HN 上也有大量用户反馈公开仓库出现 **Lazy Archiving（勾完任务忘归档）** 与 **Specs Rot（最终只用提案/任务过程模板，放弃维护长期活 spec）**。
  - **上游工程化定位（v2.3.0 `#2305`/`#2306`/`#2307`/`#2333` `lifecycle:` 与 `#2033`/`#2326` 维护模式）**：上游故意不内建 `prune` / `clean` / `log` / `reconcile`（保留至 `v2.4.0`），在 `v2.3.0` 将 CLI 程序化 `openspec archive` 合并标为**维护模式**，并新增 `lifecycle:` 作为**纯 Agent 指令投递通道**（`openspec instructions archive --json` 把 `change.archive.completed` 返回给宿主技能由 Agent 按 `suggest | auto` 执行，CLI 本身绝不代跑钩子；本仓当前钉在 `2.1.1`，因此现阶段**不得**往 `config.yaml` 写 `lifecycle:`，待未来升级 `>= 2.3.0` 后方可平滑挂载 `pnpm openspec:gc` 建议触发）。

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
本仓原本已有 [checks/gates/release.ts](../../../../checks/gates/release.ts#L10-L56) 严格校验的发版 Tag 规范（无 `v` 前缀且与 `package.json` 绑定，轻量 Tag 会告警），不宜为了归档切分另造非发版 Git Tag 命名。因此最干净、零 Tag 门禁摩擦的工程选择是：**`epochs[]` 记录切分前主干父提交 `parentSha`**（恰逢发版时可选附记既有 `releaseTag`）。因为切分提交本身落在 `master` 主干上，其父提交永久留在主干祖先链中，既不会被 `git gc` 回收、也与主干共享 packfile delta 压缩、还零新增任何 `refs/` 握手成本，日常开发、构建、`verify`、`openspec:check` 对浅克隆（`--depth=1`）完全零依赖；只有偶尔按需考古（L2）时才按 `parentSha` 执行 `git show`。

---

## 四、本仓 OpenSpec Archive 专属耦合与 6 处源码级解耦点

经逐文件扒查 `@fission-ai/openspec` `2.1.1` 上游源码与本仓定制脚本/门禁，确认**上游硬束缚极小，真正的重耦合全部在自研定制层**，收拢为以下 6 处精确解耦点：

1. **保留 `openspec/changes/archive/` 目录壳兼容上游 CLI，四象限宪法零改动**：
   - `@fission-ai/openspec` `2.1.1` `openspec validate --all --strict` 枚举 `openspec/changes/` 下非 `archive` 目录；`openspec archive` 固定写入 `openspec/changes/archive/YYYY-MM-DD-<id>/`。因此必须保留 `openspec/changes/archive/` 目录路径本身，只削减滞留其中的历史变更目录数量；`openspec/specs/`、`rejected/`、`policies/`、`schemas/bizsim/` 与 `CAPABILITIES.md` 全保持不变。
2. **废除 `## Process-only archive` 全量流水账，瘦身 `STATUS.md`（129 KB → ~9 KB）**：
   - 根源在三处：[archive-status.ts](../../../../checks/gates/archive-status.ts#L55-L120) 强制 `## Process-only archive` 逐条列举全部无 spec 变更并核对每个 `YYYY-MM-DD-...` 目录及 `proposal.md` banner；[openspec/config.yaml](../../../../openspec/config.yaml#L96) 在 closeout 提示每次补写；[archive-change.ts](../../../../tools/openspec/archive-change.ts#L250-L256) 每次归档发出催更告警。
   - **解法**：取消 `## Process-only archive` 整节及 `archive-status.ts` 的双向盘面校验；`STATUS.md` 收敛为高价值人工地图（`Run-schema eras`、`Superseded or amended`、`Load-bearing history`、`Current-spec debt`）；`archive-status.ts` 对变更名存在性校验放宽为 **`在盘热窗 dirSet ∪ 机读账本 prunedChanges`**，对 `Superseded or amended` 的 `proposal.md` banner 双向核对仅在目标仍位于热窗盘面时执行（出树变更视为已在归档前验明）。
3. **接住隐藏大暗坑：`resolveChange()` 与 `changeFacts()` 双重兜底**：
   - [checks/gates/lib.ts](../../../../checks/gates/lib.ts#L128-L146) 的 `resolveChange` 被 7 处门禁与工具调用（`openspec.ts`、`archive-change.ts`、`new-change.ts`、`move.ts`、`card.ts`、`probes/analyze/backlog.ts`）；同时 [tools/backlog/card.ts](../../../../tools/backlog/card.ts#L416-L470) 的 `changeFacts` 会直接读取变更目录里的 `.openspec.yaml`、`proposal.md`、`tasks.md` 与 `specs/` 来判定 `class`/`seam`/`review` 级别。
   - **双重防护解法**：① `gc` 实行 Fail-closed 守卫——凡被活跃 `openspec/changes/` 或活跃 `_backlog/{issues,bugs}/` 点名引用的变更，**禁止出树**；② 仍为历史卡或追溯需求在 `ledger.json#prunedChanges` 中为每个出树变更保留极简只读元数据 `{ epoch, class, skipSpecs, hasDelta, guarded }`，让 `resolveChange`（返回 `{ archived: true, pruned: true, ... }`）与 `changeFacts` 无须读盘即可精确解析，且附带只增不减单调守卫。
4. **`removedRequirementErrors` 收敛为 40 条 capability-scoped tombstone + 热窗扫描**：
   - [openspec.ts](../../../../checks/gates/openspec.ts#L1752-L1795) 每次扫描 556 目录，实际全史只有 24 个目录含 `REMOVED`/`RENAMED`，去重后共 33 条 `REMOVED` + 7 条 `RENAMED FROM` = 40 条字符串（按 capability 分组 `< 2 KB`）。
   - **解法**：`removedRequirementErrors` 改为读取 **`ledger.json#retiredRequirements` ∪ 热窗在盘 `specs/**`**，既消除全量遍历，又保持 100% 永久防回潮精度。
5. **`INDEX.md` 热窗化（严守 `R-056`）与 `surface.ts` 重定向覆盖并集**：
   - [archive-index.ts](../../../../tools/openspec/archive-index.ts#L69-L106) 仍独占生成 [INDEX.md](../../../../openspec/changes/archive/INDEX.md)：主表只索引热窗在盘变更，底部自动生成 `## Sealed epochs` 汇总表（列出各期范围、数目、锚点与 `pnpm openspec:history <id>` 指路）。
   - [surface.ts](../../../../checks/gates/surface.ts#L152) 的 `FROZEN_ROOTS` + `ledgerUseErrors` 接入 OpenSpec `ledger.json#coveredRedirects`，与在盘热窗命中取并集（并解除两冻结区任意一方缩减时的无文件误报），消除 CI `--strict-warnings` 假红。
6. **解耦活文档仅剩的 2 条具体归档提案链接**：
   - 经全仓排查（非归档区仅 6 条链接指向 `openspec/changes/archive/`，其中 4 条指向顶层 `STATUS.md`/`INDEX.md`），仅有 [bug-fix.md](../../../../openspec/methods/bug-fix.md#L472-L476) 尾部 `Worked clusters` 写了 2 条 11 月归档提案相对路径链接。将其改为纯反引号变更 ID + `pnpm openspec:history <id>` 指路后，非归档区与具体历史变更目录彻底零文件耦合；`openspec/rejected/` 中 118 处 `Origin:` 均为纯文本 ID，无需改动。

---

## 五、OpenSpec 原生视角与“不破坏原始思路”防困惑审计（核验至 `v2.4.0`）

把历史归档移出工作树前，必须先回答一个根本问题：**`@fission-ai/openspec` 自身的设计哲学与逐命令源码究竟怎么看这件事？会不会让原生 CLI、Agent 技能或未来升级困惑？** 对照上游 `v2.1.1 → v2.4.0` 源码逐条核验，结论如下：

### 1. 不破坏 OpenSpec 原始思路的四条边界铁律

1. **文件系统保存状态，CLI 只解释状态**：不篡改、不劫持上游目录语义。`openspec/specs/` 仍是唯一现行行为基线（Snapshot），`openspec/changes/` 仍是活跃变更工作区，`openspec/changes/archive/` 仍是真实存在的归档入口目录（且按上游 `#2052` 要求，**`archive/` 目录本身不得为 symlink**）。
2. **协议层 vs 仓内外置层（`[外置]`）严格分界**：所有冷存索引、账本、GC 与查档工具都属于本仓外置生命周期治理设施，不假装成 `@fission-ai/openspec` 原生协议字段；尤其**绝不**在 `.openspec.yaml` 中塞入非 `x-` 自定义键（否则 `openspec validate --strict` 会报未知键告警并失败）。
3. **归档只记录历史快照，`openspec/specs/` + `openspec/rejected/` 才是现行与禁忌权威**：热窗之外的旧目录从 `HEAD` 工作树移入 Git 历史，不改变“只通过 delta + archive 演进主 specs”的契约规则。
4. **单文件外挂、零子目录污染**：元数据收敛进单一普通文件 `openspec/changes/archive/<ledger>.json`，绝不往 `openspec/changes/archive/` 下塞进任何“分组/冷区子目录”。

### 2. 逐命令源码级兼容性核验（`v2.1.1 → v2.4.0`）

上游在 `<upstream-openspec>/src/core/list.ts`、`<upstream-openspec>/src/commands/validate.ts` 与 `<upstream-openspec>/src/utils/item-discovery.ts` 中对 `openspec/changes/archive/` 采用**完全一致的枚举规则**：只扫描 **`entry.isDirectory() && !entry.name.startsWith('.')`** 的子目录，**所有顶层普通文件（`.md` / `.json`）都被 100% 跳过**。

| 上游 OpenSpec 命令 | 源码真实行为（核验至 `v2.4.0`） | 放 `STATUS.md` / `INDEX.md` / `ledger.json` | 建 `_cold/` 或 `YYYY-MM/` 子目录 | 老目录 `git rm` 出树（留 50 热窗） |
|---|---|---|---|---|
| `openspec validate --all --strict` | `<upstream-openspec>/src/core/view.ts` / `shared.ts` 仅扫非 `archive` 子目录 | 零影响 | 零影响 | 零影响 |
| **`openspec list --archived` / `--all`** | `<upstream-openspec>/src/core/list.ts`：`entry.isDirectory() && !name.startsWith('.')` | **完全忽略（安全）** | **💥 把 `_cold/` 当归档变更扫，甚至遍历里面 `tasks.md`！** | 只列当前热窗 50 个（需在 `context:` 告知原因） |
| **`openspec validate --archived`** | `<upstream-openspec>/src/commands/validate.ts`：`entry.isDirectory() && !name.startsWith('.')` | **完全忽略（安全）** | **💥 把 `_cold/` 当变更检查 `tasks.md`！** | 利好：只校验热窗 50 个（全 `v2+` 洁净历史） |
| `openspec completion` | `<upstream-openspec>/src/utils/item-discovery.ts` 同上只认非隐藏子目录 | **完全忽略（安全）** | **💥 污染 shell 自动补全** | 补全聚焦最近 50 个热变 |
| `openspec view` / `show` | `view.ts`（`v1.14.1 #2031` 已撤归档分区）、`<upstream-openspec>/src/commands/show.ts` 只看活跃 `changes` 与 `specs` | 不读取 `archive/` | 不读取 `archive/` | 零影响 |
| `openspec doctor` / `store` | `<upstream-openspec>/src/core/openspec-root.ts` 仅检 `archive` 为目录（或缺失） | **完全安全** | — | 只要 `archive/` 目录存在即 `healthy` |
| `openspec archive` | `<upstream-openspec>/src/core/archive.ts`：要求 `archive/` 非 symlink（`#2052`），写前查盘面重名（`#2277`） | **完全安全** | — | 需补 `ledger` 重名碰撞拦截（见下） |

> **上游源码级铁证**：以前否决 `_cold/` 与 `YYYY-MM/` 主要出于工作树卫生；查完上游源码后又多了决定性一票——OpenSpec CLI 会把 `openspec/changes/archive/` 下一切非点号子目录直接当成一个 archived change！因此只有**顶层单文件 `ledger.json` + 扁平热窗 + 老目录 `git rm` 出树**能与 `@fission-ai/openspec` 100% 相安无事。

### 3. 防困惑三项显性护栏（护住 Agent 认知、重名边界与未来升级）

1. **护住 AI Agent / 原生 Skill 不把“热窗不在盘”误当“历史丢失”**：
   - OpenSpec 原生 `router` 技能与 `specs_truth` 惯例均假设 `openspec/changes/archive/` 保存全量历史且用 `openspec list --archived` / `grep` 查询。
   - **护栏**：在 [openspec/config.yaml](../../../../openspec/config.yaml) 的 **`context:`**（全协议唯一在 explore / propose / apply / archive 全生命周期必注入的通道，且受 **50 KB** 运行时硬上限约束）写入 **2–3 行简短说明（~250 B）**：明确指出 `openspec/changes/archive/` 由本仓 `[外置]` 代谢保留最新 ~50 个热窗，更早历史密封于 Git 并由 `ledger.json` 索引、通过 `pnpm openspec:history <id>` 按需直读，勿将缺盘误判为被删，也勿手改 `INDEX.md` / `ledger.json`。
   - **前向兼容**：① 上游 `v2.4.0` `openspec preset extract` 规定 `rules`/`operations`/`lifecycle` 可抽进跨项目 preset，而 **`context:` 故意留在项目本地**——把热窗口径写进 `context:` 未来绝不污染共享 preset；② `ledger.json` 放在 `openspec/changes/archive/` 内与规划根共存，未来若迁往外部 `store` 仓也可整树跟着走。
2. **封堵归档目标重名盲区（上游 `#2277`）**：
   - OpenSpec 原生重名检查只看工作树 `archive/<target-name>`，看不见已出树历史；若未来新建或归档一个恰好与 `ledger.json#prunedChanges` 同日期前缀重名的变更，账本键会撞车。
   - **护栏**：在 [new-change.ts](../../../../tools/openspec/new-change.ts#L151-L155) 与 [archive-change.ts](../../../../tools/openspec/archive-change.ts#L161-L193) 加入对 `ledger.json#prunedChanges` 的冲突检测，拒绝命名或归档撞车已密封的变更目录名。
3. **YAML 与校验边界护栏**：
   - 维护 [openspec/config.yaml](../../../../openspec/config.yaml#L96) 的 `operations.archive.guidance`（现为列表格式，含 `: ` 时受上游 `#1984` 解析规则制约）必须保持整条双引号包裹，否则整组 rules/guidance 会因 YAML mapping 误判被静默丢弃；
   - 在落地验证环节显式纳入 **`openspec validate --archived`** 与 **`openspec list --archived --json`**，实际检验上游归档命令在 `STATUS.md` + `INDEX.md` + `ledger.json` 共存下无任何警告或异常识别。

---

## 六、定版架构：三层物理渐进披露（L0 / L1 / L2）与单一机读账本

与 Backlog Archive 的 [L0/L1/L2 架构](backlog-archive.md) 保持物理同构、账本与工具完全独立、边界各自封口：

```text
L0（工作树热面 — 保留 openspec/changes/archive/ 目录壳，默认只留最新 50 个变更）
  └── openspec/changes/archive/YYYY-MM-DD-<id>/   ~50 目录 / ~250 文件（较基线 2,649 文件 -91%）
                                                  附带效应：40 个早期 v1 格式旧目录全部干净退场

L1（归档顶层三件套 — 门禁、索引、人工导读唯一常驻面，总重 < 65 KB，--depth=1 零依赖）
  ├── openspec/changes/archive/STATUS.md          ~9 KB（高价值人工地图：Eras / Superseded / Load-bearing / Debt）
  ├── openspec/changes/archive/INDEX.md           ~18 KB（pnpm openspec:index 生成：热窗主表 + Sealed epochs 表）
  └── openspec/changes/archive/<ledger>.json      实装位置 openspec/changes/archive/ 下的 ledger.json（schema v1）
      ├── epochs[]                                { id, date, parentSha, releaseTag?, fromDate, toDate, count }
      ├── retiredRequirements                     按 capability 存储全部历史 REMOVED / RENAMED FROM（< 2 KB）
      ├── coveredRedirects                        已出树变更命中过的退休路径去重集（供 surface.ts 合并）
      └── prunedChanges                           已出树变更字典 { epoch, class, skipSpecs, hasDelta, guarded }
                                                  （只增不减单调守卫；支撑 resolveChange / changeFacts / archive-status）

L2（Git 对象库冷史原文 — 物理不在工作树，按需 1 秒直达）
  └── Git 历史对象库（零额外分支、零新增 Git Tag 污染）
      └── pnpm openspec:history <id>  →  查 ledger prunedChanges + epochs[].parentSha  →  git show <parentSha>:<path>
```

### 明确否决的备选方案（Owner 长期视角）

| 被否决方案 | 为什么看起来省事 | Owner 视角为什么明确否决 |
|---|---|---|
| **仅按 30 天窗口清理** | 符合常见日志直觉 | 实测 **73.2%（407/556）** 归档落在近 30 天内，按月清理只切得动 26.8%，工作树仍长期堆积近两千文件。 |
| **树内建 `_cold/` 或 `YYYY-MM/` 子目录** | 不用改 `resolveChange` / `surface` / `git show` | 工作树文件总量继续每年涨向数千至上万个，`.rgignore` 挡不住 GitHub Web、IDE 与 `git ls-files`，且日后真要出树还得重交一遍迁移税；同时破坏 `openspec/changes/archive/YYYY-MM-DD-<id>/` 扁平目录假设。 |
| **只删归档内 `specs/` delta 留在树内** | 参考 OpenSpec `#1985` 局部讨论 | 实测 `specs/` 只占归档字节 **10.9%**，88.3% 体积仍在 `proposal`/`design`/`tasks`，且直接违背 [R-050](../../../../openspec/rejected/repo.md)“不原地重写冻结历史”。 |
| **为 11 条 `Load-bearing` 设 `pinned` 物理白名单** | 省去出树后一次查档调用 | 在工作树制造长期特例口子，一旦后续“值得保留”的变更继续加入 `pinned`，热窗封装将被例外慢慢腐蚀；还会把早期 `v1` 老目录永远钉在盘面上。[STATUS.md](../../../../openspec/changes/archive/STATUS.md#L297-L311) 原文已许可只要保持可发现即可重标或出树。 |
| **新打冷存 Git Tag 或建 Orphan 分支** | 看似显式标出历史快照 | 本仓 [release.ts](../../../../checks/gates/release.ts#L10-L56) 有严格发版 Tag 校验，额外 Tag 污染 `refs/tags` 列表；Orphan 分支破坏主干 packfile delta 压缩。 |

---

## 七、Owner 终定拍板（O1–O5，2026-12-13）

| 决策点 | 终定方案 | 核心依据 |
|---|---|---|
| **O1 热窗口径** | **工作树固定留最新 `50` 个变更（`--keep 50`）+ 发版顺手切分 + `> 100` 目录门禁软提示** | 既对抗 AI 高频迭代下 73.2% 集中在近 30 天的密度，又保证任意时刻 `openspec/changes/archive/` 恒定有界（~250 文件），且顺带清空早期 40 个 `v1` 目录。 |
| **O2 `STATUS.md` 瘦身** | **彻底撤掉 `## Process-only archive` 章节及对应门禁，同步改 [config.yaml](../../../../openspec/config.yaml#L96)** | 砍掉 92.8%（120 KB）零决策价值的日常流水账与每次归档后的手写摩擦税；无 spec 变更已由 `INDEX.md` + `ledger.json` 自动记录。 |
| **O3 11 条 `Load-bearing`** | **统一出树（不搞 `pinned` 物理例外）；在 `STATUS.md` 保持 11 条要点与契约锚点，由 `archive-status` 校验存在性** | 一致性高于特例；原文留在主干提交与 `STATUS.md` 导读下，通过 `pnpm openspec:history <id>` 一条命令直接还原完整正文。 |
| **O4 40 条退役条款** | **按 capability 固化进 `ledger.json#retiredRequirements`（< 2 KB）** | 以不足 2 KB 固定元数据换取 `removedRequirementErrors` 100% 永久防回潮，门禁零妥协。 |
| **O5 Git 冷存锚点** | **`epochs[]` 记录切分前 `parentSha`（零新 Tag；发版时切分可选附记既有发版 Tag）** | 复用主干祖先不可变链、共享 packfile、零 Tag 门禁冲突，且 L0 + L1 对 `--depth=1` 浅克隆 100% 零依赖。 |

---

## 八、三切片落地路线图（单一原子治理变更 `openspec-archive-metabolism`）

遵循 [R-049](../../../../openspec/rejected/repo.md)，不按层拆碎，全部作为单一治理变更（`skip_specs: true`，`seam: gate`，因触及 `checks/gates/` 与 `openspec/` 流程需 `review: user` 或独立 `subagent` 复核）按以下 3 个有序切片落地：

1. **Slice 1（瘦身、账本地基与解耦防冲突 — 本阶段不删归档目录）**：
   - 实现 `ledger.json`（实装于 `openspec/changes/archive/`）schema v1 解析/校验与 `prunedChanges` 只增不减单调守卫；
   - 升级 [archive-status.ts](../../../../checks/gates/archive-status.ts) 并同步瘦身 [STATUS.md](../../../../openspec/changes/archive/STATUS.md)（129 KB → ~9 KB，废除 `Process-only archive`）；
   - 升级 [lib.ts](../../../../checks/gates/lib.ts#L128-L146)（`resolveChange`）、[card.ts](../../../../tools/backlog/card.ts#L416-L470)（`changeFacts`）、[openspec.ts](../../../../checks/gates/openspec.ts#L1752-L1795)（`removedRequirementErrors`）、[archive-index.ts](../../../../tools/openspec/archive-index.ts)（热窗主表 + `## Sealed epochs`）、[surface.ts](../../../../checks/gates/surface.ts#L152)（合并 `coveredRedirects`）；
   - 在 [new-change.ts](../../../../tools/openspec/new-change.ts) 与 [archive-change.ts](../../../../tools/openspec/archive-change.ts) 补上针对 `ledger.json#prunedChanges` 的已出树重名/冲突拦截（封堵 `#2277` 盲区）；
   - 解耦 [bug-fix.md](../../../../openspec/methods/bug-fix.md#L472-L476) 2 条提案相对链接；补齐单调性、banner 边界、40 条 tombstone 等价、`--strict-warnings` 零告警、重名冲突拦截与 `resolveChange`/`changeFacts` 回退测试。
2. **Slice 2（确定性 GC、L2 查档探针与软容量提示）**：
   - 新增 `tools/openspec/<gc>.ts`（`pnpm openspec:gc`，`operate` 面，默认 `--dry-run` / `--apply`，`--keep 50`、`--release-tag`），内建 **5 道 Fail-closed 守卫**：① 拒绝切出被活跃 `openspec/changes/` 或活跃 `_backlog/{issues,bugs}/` 点名引用的变更；② 拒绝制造非归档区 Markdown 断链；③ 出树前必须全量通过 `auditArchive`、`statusAuditErrors` 与 `removedRequirementErrors`；④ 先写账本（epochs/retiredRequirements/coveredRedirects/prunedChanges）再执行 `git rm -r` 与重建 `INDEX.md`；⑤ 重复运行幂等（并保持 `openspec/changes/archive/` 为真实目录非 symlink）；
   - 新增 `probes/analyze/<openspec-history>.ts`（`pnpm openspec:history <id>`，`show` 面）；
   - 在 `openspec` gate 增加软容量提示（归档目录 `> 100` 时提醒执行 `pnpm openspec:gc`）。
3. **Slice 3（首轮切分落盘与 `openspec/` 治理文档同步）**：
   - 运行 `pnpm openspec:gc --apply` 将工作树从 556 目录 / 2,649 文件切分收敛至最新 50 目录 / ~250 文件，`INDEX.md` 同步从 167 KiB 降至 ~18 KiB；
   - 同步更新 [openspec/AGENTS.md](../../../../openspec/AGENTS.md)（严守 [process.ts](../../../../checks/gates/process.ts#L127-L130) **60 非空行预算**）、[openspec/config.yaml](../../../../openspec/config.yaml)（在 `context:` 增加 2–3 行 ~250 B `[外置]` 热窗指路，并在双引号包裹的 `operations.archive.guidance` 中移除 `process-only` 提示）、[openspec/changes/archive/README.md](../../../../openspec/changes/archive/README.md)、[docs/engineering/surfaces.md](../../../../docs/engineering/surfaces.md) 与 [openspec/triggers.md](../../../../openspec/triggers.md#L40) `T-033`；
   - 全量跑通 `openspec validate --all --strict`、**`openspec validate --archived`**、**`openspec list --archived --json`**、`pnpm openspec:check`、`pnpm verify --strict-warnings` 与 `pnpm test:checks`。
