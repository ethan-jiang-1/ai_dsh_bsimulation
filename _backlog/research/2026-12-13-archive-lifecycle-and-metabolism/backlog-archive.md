---
topic: archive-lifecycle-and-metabolism
intent: 独立研究 Backlog 归档（_backlog/_archive/）的三类异质子池、通用仓库治理先例、本仓专属耦合、按子池分治的自动化代谢方案与待定决策点
---

# 专题 2：Backlog Archive（`_backlog/_archive/`）的生命周期与自动化代谢

本文只讨论 **Backlog Archive**（`_backlog/_archive/`），完全独立于 OpenSpec（后者见 [openspec-archive.md](openspec-archive.md)）。即使一个仓库完全不用 OpenSpec，只要在仓内长期沉淀 issue、bug 和调研记录，就必然面临同样的问题。承接议题：[2026-12-13-frozen-archive-rescan-cost](../../issues/2026-12-13-frozen-archive-rescan-cost.md) 与 [T-033](../../../openspec/triggers.md)。

## 一、问题边界：通用仓库过程池，零上游框架束缚

与 OpenSpec Archive 相比，Backlog Archive 的基本属性截然不同：

1. **非权威过程账本**：[_backlog/AGENTS.md](../../AGENTS.md) 明确将其定性为 *Non-authoritative intent*——真正有约束力的系统行为已经进入代码、测试、文档或契约，已结/已修卡片只是“曾经为什么动过”的过程凭据。
2. **100% 本仓自建，零上游工具制约**：没有 `@fission-ai/openspec` 这类外部 CLI 对目录名或文件形状做硬限制，规则、脚本、门禁完全由本仓掌握，改造自由度极高、阻力极低。
3. **产品侧零依赖**：截至 `2026-12-13`，`_backlog/_archive/` 共 **1,140 个磁盘文件**（`1,139` 跟踪文件 / `10.82 MB` 逻辑体积 / `13 MB` 磁盘占用），而产品包 `packages/bizsim-pack/` 对它有 **0 处引用**。

### 同构外部先例：Beads（`steveyegge/beads`）的记忆衰减与压缩

在通用 AI-Agent 仓库工程里，最贴近的先例是 **Beads（`steveyegge/beads`）**——一个 Git 原生的任务记忆系统。它面对的痛点与我们一模一样：agent 在仓内高速创建和关闭大量工单，导致历史记录迅速淹没工作集。Beads 引入了 **Semantic Memory Decay / Compaction（语义记忆衰减与压缩）**：
- 刚关闭的任务留在近期工作窗内（便于回溯最近几周的上下文）；
- 超过时间窗后，把需要长期保留的汇总事实（统计、状态、关键计数）压缩固化下来，原始详文退出日常工作集。

在 Git 仓库里，甚至不需要复杂的摘要改写——因为 **Git 历史本身就永久保存了原始卡片全文**，我们要做的只是把“依然有用的衍生事实”提前外化固牢，再把过了热窗的原始卡片自动请出工作树。

## 二、核心洞察：`_backlog/_archive/` 内含三个异质子池，应当分池治理

实测解剖（详见 [基线记录](2026-12-13-archive-anatomy-and-coupling-baseline.md)）显示，`_backlog/_archive/` 内部并不是铁板一块，而是三个寿命、吸收出口与体量特征迥异的子池：

| 子池 | 实测规模 | 占 Backlog 归档比 | 核心知识吸收去向 | 真实外部读方 |
|---|---|---|---|---|
| **`bugs/`** | **710** 文件 / **5,730 KB** | **62.3%** 文件 / **52.9%** 体积 | 修复代码 + 永久回归测试 + [defect-families.json](../../../probes/analyze/defect-families.json) + `Next BUG ID` | [new.ts](../../../tools/backlog/new.ts)（取下一号，已有计数器兜底） + [escape-rate.ts](../../../probes/analyze/escape-rate.ts)（默认仅看近 30 天） |
| **`issues/`** | **145** 文件 / **1,435 KB** | **12.7%** 文件 / **13.3%** 体积 | 落地代码 / 文档 / 规范变更（如有） | [docs-links.ts](../../../checks/gates/docs-links.ts)（[research/README.md](../../research/README.md) 历史回顾段 **20 条**相对链接 + `snapshots/` 1 条） |
| **`research/`** | **284** 文件 / **3,656 KB** | **24.9%** 文件 / **33.8%** 体积 | 长期参考升格入 `docs/`，或归入产出卡 / `rejected/` | [research.ts](../../../checks/gates/research.ts)（`RESEARCH_SHELVES` 索引↔目录双向校验） + `research/README.md` 3 条指向 `_archive/research/README.md` |

### 1. `bugs/`（最大膨胀源、最典型的“过去了就过去了”）

- **为什么最干脆**：已修（`已修`）/ 不修（`不修`）的 bug 卡是所有归档里生命周期最短的一类——占了整个 `_backlog/_archive/` 超过六成的文件和一半以上的体积（`710` 张卡 / `5.73 MB`）。真正值得留存的资产全部已经外化：
  - 代码修复在源码里；
  - 永久防复发护栏在 `tests/` 的回归用例里；
  - 系统性缺陷家族归因在 [defect-families.json](../../../probes/analyze/defect-families.json)；
  - 唯一编号序列水位在 [_backlog/bugs/README.md](../../bugs/README.md) 的 **`Next BUG ID`**（且 [new.ts](../../../tools/backlog/new.ts#L82-L86) 已经内建读取该计数器的逻辑）。
- **天然适配 30 天热窗**：[escape-rate.ts](../../../probes/analyze/escape-rate.ts#L22) 默认统计窗口本就是 `DEFAULT_DAYS = 30`！超过 30 天的单张 bug 卡片在日常开发中几乎零读取价值。
- **专属代谢策略**：
  1. 保留最近 **30 天**已归档 bug 在 `_backlog/_archive/bugs/` 作为热窗；
  2. 超过 30 天批量清理前，自动执行两项固化：① 校验 `Next BUG ID` 严格大于待出树最大编号并加门禁保护永不回退；② 把该批次周期的逃逸统计（总 bug 数、P0/P1 占比、回归车道分布、各家族计数）追加进一份极简的历史统计 JSON（`probes/analyze/<escape-history>.json`）；
  3. 直接 `git rm` 出树（原文留在 Git 历史）。单这一池就能立刻卸载掉绝大多数存量与未来增量。

### 2. `issues/`（需求推敲记录：重点先断掉活文档对归档卡的相对路径依赖）

- **现状与特征**：145 张卡片（`1.44 MB`），是已结工单的意图推敲记录。它们的内容已经交付给对应代码、测试或文档。
- **当前唯一的卡点**：并非运行依赖，而是**文档链接形态**——[_backlog/research/README.md](../../research/README.md) 底部的历史回顾自然段里堆了 **20 条**相对路径 Markdown 链接直指 `_backlog/_archive/issues/`（另有 1 条在 [snapshots/session/lead-short/README.md](../../../snapshots/session/lead-short/README.md)），导致 [docs-links.ts](../../../checks/gates/docs-links.ts) 不允许把那些文件直接移出工作树。
- **专属代谢策略**：
  1. **清理引用约定**：活文档引用已归档/将出树的历史卡时，只写卡号文本（如反引号卡名），不再用会随出树断裂的相对路径链接（把 `research/README.md` 底部长段落也一并瘦身）；
  2. 设置滚动热窗（如 30 天或 60 天）；到期预检确认无任何活跃文档相对链接指向它后出树，[docs-links.ts](../../../checks/gates/docs-links.ts#L46-L78) 的 `archivePointerErrors` 仅校验热窗内的卡片。

### 3. `research/`（专题调研：含大体积二进制/图片资产，需带“晋升核对”）

- **现状与特征**：284 个文件（`3.66 MB`），除了 252 份 `.md`，还混有 `11` 张 `.svg`、`7` 张 `.png`、`5` 个 `.html`、`4` 个 `.css` 等研究资产与原型附件，单题体量远高于单张 card。
- **已有制度但未闭环**：[_backlog/research/README.md](../../research/README.md) 明确写着“价值越过所有卡的留存型参考归 `docs/`，不收进 `_backlog/research/`”。但现实里研究目录一旦归档到 `_backlog/_archive/research/`，就再也没有第二道代谢把它们移走。
- **专属代谢策略**：
  1. 可配置比 `bugs/` 更宽容一点的热窗（例如 **60–90 天**，或至少确认全部关联消费卡都已进冷窗）；
  2. 出树前多一道**轻量晋升检查**：确认这篇研究如果包含跨周期长期规范/架构图，已经合入 `docs/` 或相关规范中（无需再留在临时调研区）；
  3. 整题目录连同图片/资产一并出树；`_backlog/_archive/research/README.md` 拆为“热窗目录表（与盘上目录 1:1 校验）”+“冷史摘要记录（仅保留一行题名、结论与对应 Git 锚点，不再要求工作树有对应目录）”。

## 三、本仓 Backlog Archive 专属耦合与最小解耦清单

要让 `_backlog/_archive/` 实现可自动出树，只需改以下 6 处本仓自有脚本（完整坐标见 [基线记录](2026-12-13-archive-anatomy-and-coupling-baseline.md)）：

| 耦合点 | 现状限制 | 最小解耦改法 |
|---|---|---|
| [new.ts](../../../tools/backlog/new.ts#L73-L99) | `nextBugId` 扫工作树 `_backlog/_archive/bugs/`，虽然已读 `Next BUG ID` 计数器兜底，但没有防止计数器被意外改小的守卫 | 新增一条单调检查：提交/门禁保证 `_backlog/bugs/README.md` 的 `Next BUG ID` 只能增大、不得低于历史最大值 |
| [escape-rate.ts](../../../probes/analyze/escape-rate.ts#L329-L357) | 全史统计直接遍历 `_backlog/_archive/bugs/` | 拆成“冷史固化汇总 JSON + 热窗在盘原始卡”两段拼接；默认 30 天窗口只读热窗，零误差、速度更快 |
| [docs-links.ts](../../../checks/gates/docs-links.ts#L46-L78) | `archivePointerErrors` 遍历 `_backlog/_archive/`；同时禁止活文档指向不存在的归档路径 | `archivePointerErrors` 只扫热窗；清理 `_backlog/research/README.md` 底部历史回顾段中的 20 条相对路径链接 |
| [research.ts](../../../checks/gates/research.ts#L82-L184) | `RESEARCH_SHELVES` 要求 `_backlog/_archive/research/README.md` 中出现的目录名必须在工作树存在 | 允许归档索引页存在“已出树冷史”摘要段（或仅校验热窗段落与磁盘目录双向一致） |
| [surface.ts](../../../checks/gates/surface.ts#L147) & [L513-L565](../../../checks/gates/surface.ts#L513-L565) | `FROZEN_ROOTS` 扫描 `_backlog/_archive/` 且若为空会报错，并用它验证 `docs/reference/surface-redirects.md` 行是否被引用 | 解耦非空断言与“必须靠存量冻结文件来证明重定向表有效”的耦合 |
| [openspec.ts](../../../checks/gates/openspec.ts#L1590) & [card.ts](../../../tools/backlog/card.ts#L196-L208) | 假定终态卡存在于 `_backlog/_archive/` 工作树 | 保持活跃卡与热窗终态卡检查不变；冷卡只存在 Git 历史里，由只读探针按需调取 |

## 四、Backlog Archive 自动化代谢模型

因为没有任何上游 CLI 约束，Backlog Archive 的自动化机制可以做得非常干净、直接：

1. **按子池独立配置保留窗口（TTL）**：
   - 例如配置 `bugs: 30d`、`issues: 30d`、`research: 60–90d`（或超条数上限即触发）。
2. **Fail-closed 预检守门（先算后动，不达条件绝不删）**：
   - 确认待出树卡全部处于终态（`已结` / `已修` / `不修` / `已定性` 且无活跃消费者）；
   - 扫描全仓活文档，确认**没有任何 Markdown 相对路径链接**仍指向待出树文件（否则直接指出具体文件与行号并中止）；
   - 确认 `_backlog/bugs/README.md` 的 `Next BUG ID` 严格大于所有待出树 `BUG-NNN` 编号；
   - 确认待出树 `issues`/`bugs` 所关联的 OpenSpec 变更不在活跃开发状态。
3. **固化衍生账本**：
   - 算出待出树 `bugs/` 的周期逃逸统计，合并进 `probes/analyze/<escape-history>.json`；
   - 将待出树 `research/` 的题名与一句话结论落入冷史摘要记录。
4. **原子切出工作树（可选留锚点）**：
   - 打轻量只读 Tag（如 `archive/backlog-YYYY-MM`）或记录切分提交 SHA，随后 `git rm` 移除该批超期文件；
   - 运行全部门禁自证通过。

**工程收益**：只先落地 `bugs/` 这一条池（零文档链接依赖、连 `escape-rate` 默认窗口都天然是 30 天），就能立刻把 `_backlog/_archive/` 的存量砍掉一半以上，而且最安全、最适合作为整套代谢方案的第一个落地试点。

## 五、Backlog Archive 待拍板的决策点（B1–B4）

1. **B1 — 三个子池用同一热窗，还是差异化热窗？**
   - *选项 1（推荐，差异化）*：`bugs` 保留 **30 天**（契合 `escape-rate` 默认窗口）；`issues` 保留 **30 天**；`research` 保留 **60–90 天**（给足晋升进 `docs/` 的缓冲期）。
   - *选项 2（统一窗口）*：三池一律 30 天或统一跟发版周期切分。
2. **B2 — Backlog 出树后，要不要打 Git Tag 留索引锚点？**
   - *选项 A（直接 `git rm` + 极简汇总）*：对“过去了就过去了”的 bug/issue，既然价值已全部外化，直接 `git rm` 移除，极偶然要翻老卡时用 `git log -- _backlog/_archive/bugs/BUG-NNN-*` 即可；
   - *选项 B（打轻量 Tag + 摘要记录）*：与潜在的历史查询命令统一，每批出树打一个 Tag 方便 $O(1)$ `git show`。
3. **B3 — 是否同意把 `_backlog/research/README.md` 底部历史回顾段的 20 条相对路径链接改为纯卡号文本？**
   - 这 20 条链路纯属回顾散文，却是目前卡住 `_backlog/_archive/issues/` 与 `_backlog/_archive/bugs/` 无法出树的最大人为阻点。
4. **B4 — 自动化执行时机偏好？**
   - *选项 A（本地/维护命令一键执行 + 门禁超限提醒）*：当 `_backlog/_archive/` 超过阈值时 `verify` 告警，运行一条确定性脚本一键生成预检报告与清理提交；
   - *选项 B（定时或随版本发布流自动触发清理 PR）*。
