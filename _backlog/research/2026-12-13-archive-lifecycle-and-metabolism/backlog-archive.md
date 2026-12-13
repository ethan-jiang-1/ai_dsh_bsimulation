---
topic: archive-lifecycle-and-metabolism
intent: 独立深入研究 Backlog 归档（_backlog/_archive/）的三类异质子池、30 天时间窗陷阱、开源社区 4 大范式先例、按池分治策略、耦合解耦与自动化 GC 蓝图
---

# 专题 2：Backlog Archive（`_backlog/_archive/`）的生命周期与自动化代谢

本文只讨论 **Backlog Archive**（`_backlog/_archive/`），完全独立于 OpenSpec（后者见 [openspec-archive.md](openspec-archive.md)）。在仓内用 Markdown 管理 bug、issue 和研究记录是许多仓库通用的工程模式，即使完全不用 OpenSpec 也会遇到。承接议题：[2026-12-13-frozen-archive-rescan-cost](../../issues/2026-12-13-frozen-archive-rescan-cost.md) 与 [T-033](../../../openspec/triggers.md)。

## 一、问题边界与颠覆直觉的实测发现

与 OpenSpec Archive 相比，Backlog Archive 的基因完全不同：

1. **非权威过程池**：[_backlog/AGENTS.md](../../AGENTS.md) 明确定性其为 *Non-authoritative intent*——修复代码、回归测试、契约规范和缺陷家族账本才是成果正本；已结/已修卡片只是“曾经为什么要做”的施工工单。
2. **100% 本仓自建，零上游工具束缚**：不受 `@fission-ai/openspec` CLI 约束，目录命名、索引规则、清理周期完全自主可控。
3. **产品侧零依赖**：截至 `2026-12-13`，`_backlog/_archive/` 共 **1,141 个跟踪文件**（磁盘 `1,144` 文件 / `10.59 MB` 逻辑体积 / `13 MB` 磁盘占用），产品包 `packages/bizsim-pack/` 对其 **0 引用**。

### 关键实测：AI 高速开发下的“30 天时间窗陷阱”

在调研本仓三个子池的真实年龄曲线后，我们发现一个非常容易踩错直觉的事实（完整数据见 [基线记录](2026-12-13-archive-anatomy-and-coupling-baseline.md)）：

- **`bugs/`（710 份 / 5,730 KB）**：`<= 14 天` **399 份**、`<= 30 天` **677 份（95.4%）**、`> 30 天` 仅 **33 份（108 KB，4.6%）**；
- **`issues/`（149 份 / 1,468 KB）**：`<= 14 天` **63 份**、`<= 30 天` **100 份（67.1%）**、`> 30 天` **49 份（471 KB，32.9%）**；
- **`research/`（82 题 / 283 题内文件 / 3,621 KB）**：`<= 30 天` **35 题**、`> 30 天` **47 题（140 文件 / 1,549 KB，占体积 42.8%）**。

**这意味着什么？**
传统人工团队里，700 个 bug 往往跨 1–2 年积累，写一条 `older than 30 days` 就能清走八成以上；但在 AI 辅助高频开发下，**95.4% 的归档 bug 都在近 30 天内密集产生**。如果 `bugs/` 只用“30 天自然日窗口”，每次清理只能删 33 张卡，工作树依然会持续堆着近 700 张已修 bug 卡！因此，**`bugs/` 与 `issues/` 必须引入“数量上限（Count Cap）/ 波次封存”，而 `research/` 才最适合按时间窗配合晋升检查滚出**。

---

## 二、开源社区 4 大范式深度案例（形式各异，思考相通）

外部开源项目不一定用 `_backlog/_archive/` 这个名字，但围绕“仓内工单、执行计划和调研文档怎么代谢”，社区已经沉淀出 4 套非常成熟的范式：

### 范式 1：AI-Agent Git 原生任务追踪的“记忆衰减 + 引用守卫”

1. **Beads（`steveyegge/beads` / `gastownhall/beads`）——最直接的同构先例**
   - Steve Yegge 为多 Agent 长期协作打造的 Git 原生任务图系统。早期同样把所有工单存成工作树 JSONL 文件，在 Agent 高速运行下工单迅速堆成工作树和上下文的噪声灾难。
   - Beads 因此设计了整套显式记忆代谢命令：
     - **`bd admin compact`（Tier 1 / Tier 2 分级语义衰减）**：超过关闭阈值的旧工单做摘要降维，而不是让原始详文永远霸占活跃工作集；
     - **`bd gc` / `bd prune --older-than 30`（或 `90d`）**：按年龄自动垃圾回收已关闭项，并配套 **`bd admin cleanup`** 清理孤儿瞬态数据；
     - **核心工程纪律——活依赖安全守卫**：清理之前必须检查图依赖，**只要一个旧工单仍被任何活跃任务引用，就自动跳过、绝不盲删**；
     - **存储演进反思**：Beads 后期甚至把高频工单数据从工作树纯文件迁往 SQLite/Dolt + git-adjacent refs，正说明“把几百上千个闭单全留在工作树”在工程上是一条会撞墙的路。
2. **Backlog.md（`MrLesk/Backlog.md`）——纯 Markdown 形态最相近的仓内看板**
   - 同样把 Markdown 卡片留在仓内，但它明确划分了四段生命周期：`tasks/`（活跃）→ `completed/`（近期完成）→ `archive/tasks/`（只读归档）→ **`backlog task delete`（永久移出工作树）**。
   - **前置守门逻辑非常值得借鉴**：① 必须先处于归档状态才允许 delete；② 删除前自动检查**不存在仍引用该卡的活跃分支或 git worktree**；③ Web UI / CLI 内置按年龄和状态筛选的批量 **“Clean Up Old Tasks”** 预览与清理能力。
3. **Cline Memory Bank / Task Master**：
   - 把执行流写成滑动窗口（`progress.md` / `activeContext.md`），设定行数或里程碑阈值触发归档和修剪，严格防止“历史已完成流水账”倒灌进系统级稳定规则（`systemPatterns`）。

### 范式 2：从根本上质疑“已闭工单不该占着主分支工作树”

- **`git-bug`（`git-bug/git-bug`）与 Andrew Nesbitt《Issues in the Repo》（`nesbitt.io`）**：
  - 深刻总结了“把工单作为普通文件放进工作树”的三大弊端：
    1. **污染工作树与代码检索**（`git ls-files`、IDE 跳转、grep）；
    2. **污染主分支 `git log`**（大量只改工单状态的提交淹没真正的代码提交——对照本仓母卡实测：**44%（1,046/2,393）的提交只碰了流程目录**！）；
    3. **并发合并冲突**（多人/多 Agent 并行开卡关卡时抢同一个索引计数器或列表文件）。
  - `git-bug` 的解法是完全不用工作树文件，直接把工单写进隔离的 **`refs/bugs/*`**，靠 `git push/fetch` 同步。
  - **本仓的折中红利**：我们在“活跃推敲与刚修完阶段”保留 Markdown 文件在工作树，享受到极佳的人机可读性与 PR 一起 review 的好处；**而一旦跨过热窗进入冷归档，就应当毫不犹豫把它们请出 `HEAD` 工作树，让 Git 历史/专用 ref 接管**，兼得两头优势。

### 范式 3：Agent Harness 里的持续垃圾回收与文档园艺

- **OpenAI《Harness engineering: leveraging Codex in an agent-first world》（2026）**：
  - 仓内把任务蓝图分成 `exec-plans/active/` 与 `completed/`，同时引入两套持续自动化后台机制：
    - **Entropy Garbage Collection**：不把清理拖成大手术，而是像运行时 GC 一样周期性扫描过期过程产物并自动开清理 PR；
    - **`doc-gardening`（文档园艺）**：定期巡检死链、过期过程引用和文档漂移并自动修复——恰好对应我们每次出树前“拔掉活文档死链接”的自动守门。
- **Anthropic《Effective harnesses for long-running agents》**：
  - 将开发过程材料明确分为三类归宿：**瞬时排查草稿/失败尝试（合并前即删）**、**已完成执行计划（移入 attic/archive 隔离开活跃上下文）**、**常青经验（晋升进持久指南）**。

### 范式 4：经典工程对 `bugs` / `issues` / `research` 三类文档的寿命三分法

- **Google《Design Docs at Google》**：设计/调研稿本质是**时点快照（point-in-time artifact）**，核心价值在写完评审那一刻已经兑现；若把所有历史调研都当活文档永久留在身边，必然陷入 *documentation death spiral*——正确路径是**有长期价值的结论提炼晋升进常青 `docs/`，原文退入历史**。
- **MADR / Thoughtworks / AWS ADR**：ADR 圈子“不删除已接受 ADR”的前提是**只记极稀缺、影响长期架构格局的决定**（几百条里也极其克制）；而 710 张单点缺陷修复卡、临时性工程杂活卡根本不是架构决策，不能用 ADR 的不可删纪律强行绑架它们。
- **Kubernetes（`kubernetes/enhancements`）与 Rust（`rust-lang/rfcs`）**：把几百上千份长篇提案从主代码仓隔离出去，首要收益就是保护代码仓的 CI/CD 算力、目录整洁与审查信噪比。

---

## 三、按三个子池分治的设计（结合实测年龄与吸收出口）

| 子池 | 规模（占比） | 年龄特征 | 知识已经外化去哪里了？ | 专属代谢策略（不搞一刀切） |
|---|---|---|---|---|
| **`bugs/`** | **710** 文件 / **5,730 KB**<br>（62.1% 文件 / 53.0% 体积） | **95.4% <= 30 天**（677 份），`>30d` 仅 33 份 | 修复代码 + `tests/` 永久回归 + [defect-families.json](../../../probes/analyze/defect-families.json) + `Next BUG ID`（`721`）+ 逃逸指标 | **按数量封顶 + 波次滚出**（工作树只留最近 `50–100` 张或当前未发版波次；出树前固化周期逃逸统计 JSON + 守住 `Next BUG ID` 只增不减） |
| **`issues/`** | **149** 文件 / **1,468 KB**<br>（13.0% 文件 / 13.6% 体积） | `<= 30d` 100 份（67.1%），`> 30d` 49 份 | 交付产物已落进代码、文档或 OpenSpec 变更 | 先清理 [research/README.md](../../research/README.md#L92-L104) 底部 **20 条**相对路径回顾链接（改为纯卡号文本），随后按 **数量上限 / 14–30 天** 预检无活链后出树 |
| **`research/`** | **82 题 / 283 文件 / 3,621 KB**<br>（24.8% 文件 / 33.4% 体积，含图/前端资产） | **47 题 > 30 天**（140 文件 / 1,549 KB，**占体积 42.8%**） | 长期方法论与架构参考按规则应晋升 `docs/` 或 `rejected/` | **时间窗（如 30–60 天）+ 晋升核对**：确认无活跃消费者、长期结论已入 `docs/` 后整题目录（连同 `.svg`/`.png`/html）出树，归档索引页改为冷史摘要行 |

### 为什么 `bugs/` 是最理想的第一个落地试点？

1. **收益最大**：直接拿掉整个 `_backlog/_archive/` **62.1% 的文件数与 53.0% 的字节数**（600+ 文件立竿见影退出工作树）；
2. **耦合最浅**：全仓活文档几乎不直接写相对路径链向 `bugs/` 卡片（只有 `research/README.md` 底部回顾段那 1 条 `BUG-709` 链接）；
3. **现成接口齐备**：[new.ts](../../../tools/backlog/new.ts#L82-L86) 早已从 `_backlog/bugs/README.md` 读取 `Next BUG ID`，而 [escape-rate.ts](../../../probes/analyze/escape-rate.ts#L22) 的 `Recent 30 Days` 窗口和统计口径（710 历史 vs 677 近 30 天）已经高度结构化，只需把滚出批次的汇总计数固化进一个轻量历史 JSON（`probes/analyze/<escape-history>.json`），就能让全史趋势和近期指标分毫不差。

---

## 四、本仓 Backlog Archive 专属解耦清单与自动化 GC 闭环

### 1. 专属解耦清单（全部为本仓自有脚本，坐标见 [基线记录](2026-12-13-archive-anatomy-and-coupling-baseline.md)）

1. **[new.ts](../../../tools/backlog/new.ts#L73-L99)（BUG 号单调保底）**：为 [_backlog/bugs/README.md](../../bugs/README.md#L14) 的 `Next BUG ID` 加一条防回退校验——只要该计数器单调递增且严格大于任何曾经归档过的号，工作树里就算 0 张归档 bug 卡，`backlog:new bug` 也绝对不会撞号。
2. **[escape-rate.ts](../../../probes/analyze/escape-rate.ts#L329-L357)（统计不断档）**：支持读取「冷史固化汇总 JSON + 热窗在盘原始卡」合成 `All History`，`Recent 30 Days` 保持直接从热窗/近 30 天卡实时计算（或对近 30 天已出树的轻量 bug 也由同一份统计按月桶汇总）。
3. **[docs-links.ts](../../../checks/gates/docs-links.ts#L46-L78)（活链清理 + 收窄指针校验）**：`archivePointerErrors` 只校验工作树热窗内的 `_backlog/_archive/` 卡片；同时把 `_backlog/research/README.md` 底部回顾散文段里 20 条相对路径链接（以及 `snapshots/session/lead-short/README.md` 的 1 条链接，若其指向卡也出树）改为纯文本卡号标识，彻底消除活文档对历史归档路径的路径绑定。
4. **[research.ts](../../../checks/gates/research.ts#L82-L184)（索引页兼容冷史摘要）**：允许 `_backlog/_archive/research/README.md` 拆出「热窗目录表（与盘上目录 1:1 强校验）」与「冷史摘要表（只保留题名、结论、Git 锚点，不要求工作树目录存在）」。
5. **[surface.ts](../../../checks/gates/surface.ts#L147) & [L513-L565](../../../checks/gates/surface.ts#L513-L565)（解除非空耦合）**：移除 `_backlog/_archive` 找不到 `.md` 即报错的硬假设，并解除“必须靠在树冻结文档命中才不报 redirect warning”的耦合。
6. **[openspec.ts](../../../checks/gates/openspec.ts#L1590) & [card.ts](../../../tools/backlog/card.ts#L196-L208)**：仅对活跃池和在树热窗卡运行路径/格式检查；冷卡查档由只读 `git show` 探针按需调用。

### 2. 自动化 GC 流水线设计（借鉴 Beads + Backlog.md + OpenAI GC）

```text
[1. 策略选窗] ─> [2. Fail-closed 依赖守卫] ─> [3. 账本与摘要固化] ─> [4. 出树 + 自证]
  bugs: 数量上限     扫全仓确认零活链指向待出树    校验 Next BUG ID        可选打 Tag / 记 SHA
  issues: 上限/天数  确认无活跃消费者/未完变更     合并 escape 历史快照     git rm 移出工作树
  research: 天数+晋升 确认 research 已晋升(或无需)  写 research 冷史摘要行   跑 verify 全绿提交
```

- **Fail-closed 安全底线（宁可跳过也不误删）**：像 Beads 的依赖守卫和 Backlog.md 的引用检查一样，任何一张卡片只要还被活跃 issue、活跃 change、活跃 research 线程、或活文档的 Markdown 相对链接引用，**自动化脚本自动将其从本次待出树列表排除并报告原因**，绝不制造断链。
- **零成本可追溯**：每批出树前记录切分基线提交 SHA（或打一个低噪声 Git Tag / 写入自定义 `refs/archive/*`），真需要看某张 `BUG-123` 原文时一条命令秒出，但平时 99.9% 的开发、`git ls-files`、IDE 索引与 AI 上下文里完全清净。

---

## 五、Backlog Archive 待拍板的决策点（B1–B4）

1. **B1 — 面对 `bugs/` 95.4% 都在近 30 天内的现实，采用什么滚动策略？**
   - *选项 1（推荐，数量封顶 + 发版/周期清理）*：无论几天，工作树 `_backlog/_archive/bugs/` 最多只留最近 **`50–100` 张**（其余在确认外化与统计固化后随 GC 出树），能立刻把 710 张压到 <100 张并长期锁死上限；
   - *选项 2（波次/发版边界清理）*：随每次版本发布或每周周期清理一次，工作树仅留本波次闭单；
   - *选项 3（复合窗口）*：保留“近 14 天 **且** 不超过 100 张”。
2. **B2 — `issues/` 与 `research/` 各自用什么热窗？**
   - `issues/` 是否同 `bugs/` 一样采用数量上限（如保留最近 30–50 张）或 14–30 天窗口？
   - `research/`（47 题已超 30 天）是否采用 **30–60 天时间窗 + 晋升 `docs/` 检查**，整题（含图片与前端资产）出树并在 `_backlog/_archive/research/README.md` 留一行结论摘要？
3. **B3 — 是否同意清理 `_backlog/research/README.md` 底部历史回顾段中的 20 条相对路径链接（改为纯卡号文本）？**
   - 这是目前卡住 `issues/` 与部分 `bugs/` 无法出树的唯一人为路径绑定（`snapshots/session/lead-short/README.md` 的那 1 条要么同步改文本，要么该卡暂留白名单）。
4. **B4 — 冷史锚点与触发形态怎么选？**
   - **锚点**：对于“过去了就过去了”的 Backlog，选「仅在摘要/提交记录留基线 SHA 后直接 `git rm`（极简）」，还是选「自定义 `refs/archive/*`（零握手污染）」或「复用发版 Tag」？
   - **触发**：门禁设容量上限告警 + 一条确定性命令一键清理出树，还是接进发版流 / 定时 `doc-gardening` 自动提 PR？
