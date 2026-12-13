---
topic: archive-lifecycle-and-metabolism
intent: 独立深入研究 Backlog 归档（_backlog/_archive/）的三类异质子池、30 天时间窗陷阱、开源社区 4 大范式先例，并固化 Owner 定版的 L0/L1/L2 三层物理渐进披露与 ledger.json 长期方案
---

# 专题 2：Backlog Archive（`_backlog/_archive/`）的生命周期与自动化代谢

本文只讨论 **Backlog Archive**（`_backlog/_archive/`），完全独立于 OpenSpec（后者见 [openspec-archive.md](openspec-archive.md)）。在仓内用 Markdown 管理 bug、issue 和研究记录是许多仓库通用的工程模式，即使完全不用 OpenSpec 也会遇到。承接议题：[2026-12-13-frozen-archive-rescan-cost](../../issues/2026-12-13-frozen-archive-rescan-cost.md)、[2026-12-13-backlog-archive-metabolism](../../issues/2026-12-13-backlog-archive-metabolism.md) 与 [T-033](../../../../openspec/triggers.md)。

## 一、问题边界、历史先例与颠覆直觉的实测发现

与 OpenSpec Archive 相比，Backlog Archive 的基因完全不同：

1. **非权威过程池**：[_backlog/AGENTS.md](../../AGENTS.md) 明确定性其为 *Non-authoritative intent*——修复代码、回归测试、契约规范和缺陷家族账本才是成果正本；已结/已修卡片只是“曾经为什么要做”的施工工单。
2. **100% 本仓自建，零上游工具束缚**：不受 `@fission-ai/openspec` CLI 约束，目录命名、索引规则、清理周期完全自主可控。
3. **产品侧零依赖**：截至 `2026-12-13`，`_backlog/_archive/` 共 **1,141 个跟踪文件**（磁盘 `1,144` 文件 / `10.59 MB` 逻辑体积 / `13 MB` 磁盘占用），产品包 `packages/bizsim-pack/` 对其 **0 引用**。
4. **仓库自身已有手工清理先例**：[_backlog/_archive/README.md](../../README.md#L11-L17) 记录了 `2026-11-02 pruning`（提交 `c3896ef0`）——当时曾手工 `git rm` 过一批归档 issue/bug（仅保留被活文档引用的少数文件，原文留在 Git 历史），证明工作树不留旧卡片对日常开发零伤害；之所以 40 天后又涨回 `1,141` 文件，根因是当时**缺少机读冷账本与自动化 GC 闭环**（甚至还遗留了对已退役 `decisions.md` 的过期说明）。

### 关键实测：AI 高速开发下的“30 天时间窗陷阱”

在调研本仓三个子池的真实年龄曲线后，我们发现一个非常容易踩错直觉的事实（完整数据见 [基线记录](2026-12-13-archive-anatomy-and-coupling-baseline.md)）：

- **`bugs/`（710 份 / 5,730 KB）**：`<= 14 天` **399 份**、`<= 30 天` **677 份（95.4%）**、`> 30 天` 仅 **33 份（108 KB，4.6%）**；
- **`issues/`（149 份 / 1,468 KB）**：`<= 14 天` **63 份**、`<= 30 天` **100 份（67.1%）**、`> 30 天` **49 份（471 KB，32.9%）**；
- **`research/`（82 题 / 283 题内文件 / 3,621 KB）**：`<= 30 天` **35 题**、`> 30 天` **47 题（140 文件 / 1,549 KB，占体积 42.8%）**。

**这意味着什么？**
传统人工团队里，700 个 bug 往往跨 1–2 年积累，写一条 `older than 30 days` 就能清走八成以上；但在 AI 辅助高频开发下，**95.4% 的归档 bug 都在近 30 天内密集产生**。如果 `bugs/` 只用“30 天自然日窗口”，每次清理只能删 33 张卡，工作树依然会持续堆着近 700 张已修 bug 卡！因此，**`bugs/` 与 `issues/` 必须引入“数量上限（Count Cap）”策略，而 `research/` 才最适合按时间窗配合晋升检查滚出**。

---

## 二、开源社区 4 大范式深度案例（形式各异，思考相通）

外部开源项目不一定用 `_backlog/_archive/` 这个名字，但围绕“仓内工单、执行计划和调研文档怎么代谢”，社区已经沉淀出 4 套非常成熟的范式：

### 范式 1：AI-Agent Git 原生任务追踪的“记忆衰减 + 引用守卫”

1. **Beads（`steveyegge/beads` / `gastownhall/beads`）——最直接的同构先例**
   - Steve Yegge 为多 Agent 长期协作打造的 Git 原生任务图系统。早期同样把所有工单存成工作树 JSONL 文件，在 Agent 高速运行下工单迅速堆成工作树和上下文的噪声灾难。
   - Beads 因此设计了整套显式记忆代谢命令：**`bd admin compact`**（Tier 1 / Tier 2 分级语义衰减）、**`bd gc` / `bd prune --older-than 30`**（或 `90d`）按年龄自动垃圾回收已关闭项，以及 **`bd admin cleanup`** 清理孤儿瞬态数据。
   - **核心工程纪律——活依赖安全守卫**：清理之前必须检查图依赖，只要一个旧工单仍被任何活跃任务引用，就自动跳过、绝不盲删。
2. **Backlog.md（`MrLesk/Backlog.md`）——纯 Markdown 形态最相近的仓内看板**
   - 明确划分四段生命周期：`tasks/`（活跃）→ `completed/`（近期完成）→ `archive/tasks/`（只读归档）→ **`backlog task delete`（永久移出工作树）**。
   - **前置守门逻辑**：必须先处于归档状态，且删除前自动检查不存在仍引用该卡的活跃分支或 git worktree；Web UI / CLI 内置批量“Clean Up Old Tasks”预览与清理能力。
3. **Cline Memory Bank / Task Master**：
   - 把执行流写成滑动窗口（`progress.md` / `activeContext.md`），设定行数或里程碑阈值触发归档和修剪，严格防止历史已完成流水账倒灌进系统级稳定规则（`systemPatterns`）。

### 范式 2：从根本上质疑“已闭工单不该占着主分支工作树”

- **`git-bug`（`git-bug/git-bug`）与 Andrew Nesbitt《Issues in the Repo》（`nesbitt.io`）**：
  - 总结了“把工单作为普通文件放进工作树”的三大弊端：① 污染工作树与代码检索；② 污染主分支 `git log`（对照本仓母卡实测：**44%（1,046/2,393）的提交只碰了流程目录**）；③ 并发合并冲突（多人/多 Agent 抢同一个索引计数器）。
  - **本仓的折中红利**：在“活跃推敲与刚修完阶段”保留 Markdown 文件在工作树，享受到极佳的人机可读性与 PR 一起 review 的好处；**一旦跨过热窗进入冷归档，就把它们请出 `HEAD` 工作树，让 Git 历史与单文件冷账本接管**，兼得两头优势。

### 范式 3：Agent Harness 里的持续垃圾回收与文档园艺

- **OpenAI《Harness engineering: leveraging Codex in an agent-first world》（2026）**：将蓝图分为 `exec-plans/active/` 与 `completed/`，并引入周期性 **Entropy Garbage Collection** 与 **`doc-gardening`（文档园艺）** 自动巡检死链与陈旧引用。
- **Anthropic《Effective harnesses for long-running agents》**：将过程材料明确三分——瞬时排查草稿（合并前即删）、已完成执行计划（移入 archive 隔离活跃上下文）、常青经验（晋升进持久指南）。

### 范式 4：经典工程对 `bugs` / `issues` / `research` 三类文档的寿命三分法

- **Google《Design Docs at Google》**：设计/调研稿本质是**时点快照（point-in-time artifact）**；若把所有历史调研都当活文档永久留在身边，必然陷入 *documentation death spiral*——正确路径是**常青结论提炼晋升进 `docs/`，原文退入历史**。
- **MADR / Thoughtworks / AWS ADR**：ADR“永不删除”的前提是极稀缺的长期架构抉择；710 张单点缺陷修复卡与工程杂活卡不能套用 ADR 不可删纪律。
- **Kubernetes（`kubernetes/enhancements`）与 Rust（`rust-lang/rfcs`）**：隔离过程文档以保护主代码仓 CI/CD 与信噪比。

---

## 三、结构选型与被否决路线（Owner 长期视角）

在定案前，我们重点比较并明确否决了以下 3 条看似简单实则短视的备选结构：

| 被否决备选 | 为什么看起来有吸引力 | Owner 视角为什么明确否决（真短视点） |
|---|---|---|
| **备选 X：工作树内新增 `_cold/` 子目录 + `.rgignore` 渐进披露** | 前期少写 `escape-rate` 聚合、少改 `surface` 和 `git show` 探针 | 1. **治标不治本**：开仓 53 天已 1,141 文件，1 年后 `_cold/` 将胀至 **6,000–10,000 个小文件**，与面向开源贡献者的开发套件定位（[repo-hygiene.md](../../../../docs/engineering/repo-hygiene.md)）直接冲突；<br>2. **工作树隔离必然漏风**：`.rgignore` 挡不住 GitHub 网页文件树/搜索、IDE 索引、`git ls-files` 和 `glob`/`find`，唯一 100% 不漏风的边界是冷文件物理不在 `HEAD`；<br>3. **要交两遍迁移税**：`_cold/` 一样要改 `docs-links`/`research`/`hygiene` 和清理 20 条链接，半年后删 `_cold/` 还得重做 `ledger.json` + `git rm`；而一步到位总量也就 ~350–450 行干净 TS，完全值得一次做对。 |
| **备选 Y：`_backlog/_archive/` 按月拆 `YYYY-MM/` 子目录** | 看似按月整齐归类 | 95.4% 的 bug 集中在最近 30 天（同一个月），按月无法切分；同时会打散 [card.ts](../../../../tools/backlog/card.ts)、[move.ts](../../../../tools/backlog/move.ts)、[new.ts](../../../../tools/backlog/new.ts)、[escape-rate.ts](../../../../probes/analyze/escape-rate.ts)、[docs-links.ts](../../../../checks/gates/docs-links.ts)、[research.ts](../../../../checks/gates/research.ts) 及测试夹具。 |
| **备选 Z：改动 `_backlog/{issues,bugs,research}/` 活跃三池或加新目录** | 试图改变活跃卡存放位置 | 活跃三池文件数常年仅为个位数，无任何膨胀问题，且受 [process.ts](../../../../checks/gates/process.ts#L102-L106) 与 [R-047](../../../../openspec/rejected/repo.md) 保护，绝不应动。 |

---

## 四、定版架构：三层物理渐进披露（L0 / L1 / L2）与 `ledger.json` 契约

**真正的渐进披露，应当用“热工作树（L0）→ 单文件机读摘要（L1）→ Git 历史对象库（L2）”物理分层实现，而不是在工作树里藏 `_cold/`：**

```text
L0（工作树热面 — Agent 与人类默认只看到这里，永远恒定小体量）
  ├── _backlog/{issues,bugs,research}/          活跃池（个位数文件，不动）
  └── _backlog/_archive/{bugs,issues,research}/ 有界热窗（bugs≤60 / issues≤30 / research近30天）

L1（单文件机读冷账本 — 门禁、统计、查目唯一入口，体积恒定 O(1) < 30 KB）
  └── _backlog/_archive/<ledger>.json           (实装位置 _backlog/_archive/ 下的 ledger.json)
      ├── watermark.nextBugIdFloor              已出树最大 BUG 编号（受门禁单调护卫永不回退）
      ├── escapeStats                           recentDailyBuckets（仅留近90天按日桶，<=90项）
      │                                         + historicalRollup（>90天桶自动折叠进单一汇总）
      ├── prunedIds                             bugs 用区间压缩[[1,640]] + issues/research stem
      ├── coveredRedirects                      被出树卡覆盖过的退休路径去重数组
      └── epochs[]                              日期、切分前父提交SHA、各池出树数、冷research摘要

L2（冷史原文 — 物理不在工作树，零噪音，按需 1 秒直达）
  └── Git 历史对象库（零额外分支、零 refs/tags 污染）
      └── pnpm backlog:history <id>  →  查 ledger epochs[] 定位父提交 SHA  →  git show <sha>:<path>
```

### 1. 从真实门禁代码挖出的 3 个暗坑及 `ledger.json` 闭环解法

直接删旧文件之所以会在以前报红，是因为下面 3 个真实门禁暗坑 + 1 个天然兼容点（全部已在源码级核实）：

1. **暗坑 1 — 热窗卡互引已出树老卡会让 `docs-links` 报红**：
   - [docs-links.ts](../../../../checks/gates/docs-links.ts#L65-L76) 的 `archivePointerErrors` 扫描仍在 `_archive/{issues,bugs}/` 里的每张卡，只要卡内反引号引用了另一张卡的路径，就强制对方必须在盘存在。
   - **闭环**：`docs-links.ts` 接入 `ledger.json` 的 `prunedIds`，校验目标属于 `活跃池 ∪ 热窗 ∪ prunedIds` 之一即合法；**拼错的假 ID 依然必红**。
2. **暗坑 2 — 删旧卡会触发 `surface` warning，在 CI `--strict-warnings` 下直接变红**：
   - [surface.ts](../../../../checks/gates/surface.ts#L561-L563) 要求重定向表的每一行都在冻结 `.md` 里被命中，否则发 warning——而 CI 运行 `--strict-warnings` 会把 warning 当错误拦截。
   - **闭环**：GC 出树前收集被删卡片命中的退休路径写入 `ledger.json` 的 `coveredRedirects`；`surface.ts` 把热窗命中与 `coveredRedirects` 取并集（并移除 `_backlog/_archive` 找不到 `.md` 的非空报错）。
3. **暗坑 3 — 按数量上限清掉近 30 天内的旧 bug 会让 `escape-rate` 失真**：
   - 95.4% 的 bug 产生在近 30 天，按 `bugs <= 60` 清走 650 张会同时清走大量近 30 天内的卡。如果只做单一汇总数字，[escape-rate.ts](../../../../probes/analyze/escape-rate.ts#L329-L358) 的 `Recent 30 Days` 就会少算。
   - **闭环（$O(1)$ 空间做到 100% 精确）**：在 `ledger.json` 的 `escapeStats` 维护最近 90 天的按日聚合桶（`recentDailyBuckets`，<= 90 个键），超过 90 天的日桶自动折叠进单一 `historicalRollup`。无论清理多少张卡，`All History` 与 `Recent 30 Days`（以及任意 `--days <= 90`）输出**逐项 100% 等价**，且账本体积永久封顶！
4. **天然兼容点 — `research.ts` 仅匹配目录链接**：
   - [research.ts](../../../../checks/gates/research.ts#L71-L77) 的 `indexedThreads` 只识别目录型 Markdown 链接（目标形如 `<slug>/README.md`）。因此 `_backlog/_archive/research/README.md` 只需把热窗题保留链接表，已出树的题移入冷史摘要段（纯反引号题名 + 一句话结论 + 父提交 SHA 锚点，不写相对链接），`research.ts` 几乎零阻力兼容。

### 2. 三子池分治参数与日常运行性质

- **`bugs/`（710 → 留最近 `60` 张）**：按 BUG 号倒序留热窗；`new.ts` 取 `max(活卡, 热窗, README计数器-1, ledger.nextBugIdFloor) + 1`，受门禁单调护卫永不回退。
- **`issues/`（149 → 留最近 `30` 张）**：先清理 [_backlog/research/README.md](../../../research/README.md#L92-L104) 底部 20 条历史相对路径链接散文墙（以及检查 `snapshots/session/lead-short/README.md` 引用卡片的跳过白名单）。
- **`research/`（82 题 → 留归档后 `30 天` 内）**：出树需显式带上 `--include-research` 确认无未晋升 `docs/` 的常青结论，出树后结论摘要进 `ledger.json` 与 `_archive/research/README.md` 冷史表。
- **浅克隆零依赖**：构建、测试、`verify`、`backlog:new`、`probe:escape-rate` 全靠 `L0 + L1` 运行，100% 不依赖深层 Git 历史；只有按需执行 `backlog:history` 考古（L2）才调用 `git show`。

---

## 五、已拍板决策（2026-12-13）

1. **B1（三子池热窗刻度）**：`bugs/` 保留最近 **60 张**（破解 95.4%<=30d 陷阱）；`issues/` 保留最近 **30 张**；`research/` 保留归档后 **30 天内**（出树需显式 `--include-research` 核对）。
2. **B2（目标结构选型）**：采用 **L0（三池不动 + 热窗）+ L1（单一 `ledger.json`）+ L2（Git 历史对象 `git rm` 出树）**；明确否决 `_cold/` 留在工作树和 `YYYY-MM/` 按月子目录。
3. **B3（活文档链接清理）**：清理 [_backlog/research/README.md](../../../research/README.md#L92-L104) 底部 20 条历史相对路径散文墙（并清理 [_backlog/_archive/README.md](../../README.md) 过时的 `decisions.md` 说明）；仍被其他活文档链接（如 `snapshots/`）引用的旧卡由 `backlog:gc` Fail-closed 自动跳过。
4. **B4（冷史锚点与触发形态）**：`ledger.json` 的 `epochs[]` 记录切分前父提交 SHA（零新增 Git Tag 污染）；`judge` 层提供超限软提示（如总归档 > 250 或 `bugs/` > 120），`operate` 层提供 `pnpm backlog:gc`（默认 `--dry-run`，`--apply` 落盘，支持 `--pool` 分池运行），`show` 层提供 `pnpm backlog:history`。
