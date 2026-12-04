---
topic: adr-thickness-and-guardrails
intent: openspec/ 全量实测盘点 + 四格单权威宪法、准入纪律、推翻重开协议与跨上下文执行原则
---

# `openspec/` 实测盘点与四格单权威宪法（纪律与原则）

> 结论先行：**不在 `docs/reference/` 新建第二套 ADR 正文**。`openspec/` 本身已承载全仓绝大部分“做什么 / 什么铁律 / 什么暂缓未决 / 变更级为什么与淘汰方案”，真正缺失且 `openspec/specs/` 天生装不下的，是**“明确拒绝不用的方案与禁区（Rejected）”**的当前有效聚合层。把 `openspec/rejected/` 立在 `openspec/` 一侧后，整个契约与决策护栏闭环归位，`docs/reference/decisions.md` 与 `docs/reference/decision-homes.md` 同步退役，彻底消除双源维护。

---

## 1. `openspec/` 全量实测盘点（为什么绝不能再留双源）

基线核查（2026-12-04，`HEAD` 之后工作树）：

1. **现有 `D1..D153` 本就高度依赖 `openspec/`**：
   - 153 条决策中 **119 条（77.8%）** 的 Home 已落在 `openspec/` 内（99 条归档 change、16 条 `openspec/specs/`、1 条 `openspec/CAPABILITIES.md`、1 条 `openspec/triggers.md`、2 条其他）。
   - 指在 `openspec/` 外的 34 条里，14 条产品级 Active 决策（`D1, D2, D3, D73, D98, D100, D101, D126, D144, D145, D147` 等）逐条反查后发现**几乎全部已落成 `openspec/specs/` 规范条款**；其余主要是 47 条仓库/工程治理类 Active `D-*`（被 D150 刻意清出 `openspec/specs/`）。
2. **`openspec/` 内部已存在 6 类 ADR 性质载体**：

| 载体 | 实测规模 | 已承载内容 | 现状痛点 |
|---|---|---|---|
| `openspec/specs/` | 17 文件 · 142 KB · 152 条 Requirement · 184 条 Scenario | **做什么（WHAT）+ 运行时拒绝（WHAT NOT）**：16/17 个 `## Purpose` 声明排除项；91/152 条 Requirement（60%）自带负向条款（20 处 `SHALL NOT/MUST NOT`、28 处 `never`、42 处 `refuse`）；98/184 个 Scenario（53%）测拒绝边界 | 刻意且正确地**不写 WHY 与淘汰的架构方案**（全 142 KB 零 `D-*` 引用） |
| `openspec/policies/` | 4 文件 · 6.6 KB | **跨切面常驻准入原则**：`Boundary` / `Admission` / `Anti-pattern` 三段式，历史提案被 `triggered policies` 引用 213 次 | 与 `docs/reference/decisions.md` 零联动 |
| `openspec/triggers.md` | 1 文件 · 12.2 KB · 31 条（21 Active / 10 Resolved） | **故意未决 / 暂缓与重开条件**：18/31 条自带显式负向禁令（*do not / never*） | `decisions.md` 全表仅引用 1 条（`T-020`） |
| `openspec/changes/archive/` | **462 个归档目录**（`design.md` 1.50 MB + `proposal.md` 1.98 MB） | **单次变更的 WHY 与淘汰路线富矿**：462/462 份 `design.md` 有 `Decisions` + 实质 `Alternatives`，462/462 份 `proposal.md` 有实质 `明确不做` | 仅 90 个目录被 `D-*` 指向；**11 月 16 日（15KB 预算锁定后）至今 51 个非 bug 变更中 42 个（82%）完全跳过 `decisions.md`**，大量真实淘汰路线沉没在 462 个归档目录里 |
| `openspec/changes/archive/STATUS.md` & `INDEX.md` | `STATUS.md` 59.9 KB（已破 46 KB 读上限）；`INDEX.md` 139.5 KB | `Superseded or amended`（20 行）、`Load-bearing history`（10 行）、`Process-only`（147 行占 51.5 KB） | 与 `decisions.md` 双轨记录替代关系，且自身也因流水账逼爆单次读取上限 |
| `openspec/config.yaml` / `schemas/` / `AGENTS.md` / `methods/` | ~75 KB | 仓库工程流程原则、Stop conditions、Anti-patterns | 承接非产品治理纪律，但仍指引作者往 `docs/reference/decisions.md` 写 160 字行 |

3. **上游 `@fission-ai/openspec` 2.1.1 兼容性核查（实读源码）**：
   - `node_modules/@fission-ai/openspec/dist/utils/item-discovery.js` 与 `spec-discovery.js` 仅扫描 `openspec/specs/**/spec.md`、`openspec/changes/`、`openspec/schemas/`、`openspec/config.yaml`。
   - 在 `openspec/` 顶层新增与 `policies/`、`methods/` 平级的 `openspec/rejected/` **对上游 CLI 零冲突**；但**禁止**向 `openspec/changes/<id>/specs/` 下塞非 `spec.md` 文件（会被 `hasAnyFileUnder` 拦下）。

---

## 2. 宪法：四格单权威模型与冲突裁决（离开上下文后仍可无歧义执行）

任何人类维护者或新鲜 Agent，只要遇到“**这个决定/约束/红线/留白该写在哪、冲突时听谁的**”，一律按下面四格矩阵定位，**严禁跨格双写**：

| 格子 | 唯一权威路径 | 管什么（唯一问题） | 严格拒绝写什么（反模式） |
|---|---|---|---|
| **1. 做什么（What）** | `openspec/specs/<domain>/<cap>/spec.md` | 当前外部可观察产品行为（WHAT）及运行时 fail-closed 拒绝边界 | 内部实现/CSS/helper 名、仓库 lint 规则、架构备选对比与“为什么毙掉 B” |
| **2. 拒绝不做（Rejected）** | `openspec/rejected/<domain>.md`（6 域：`platform`, `agent`, `run`, `artifacts`, `cockpit`, `repo`） | **已评估并明确拒绝的路线、永久禁碰的架构边界、淘汰方案的真实败因，以及重开条件** | **绝不复述**已在 `specs/` 的正向能力；绝不收一次性 bugfix 的局部实现备选；绝不写未验证的空泛口号 |
| **3. 暂缓未决（Deferred）** | `openspec/triggers.md` | **故意还没定**的范围/能力、唯一合法的可观察重开信号（`T-NNN`）、以及触发前的临时禁令 | 已拍板永久拒绝的路线（归 `rejected/`）、无法在日常工作中观察到的抽象条件 |
| **4. 全仓大宪法（Policies & Charter）** | `CHARTER.md`（不变量总索引）+ `openspec/policies/*.md`（4 份跨切面准入政策） | 跨越所有域的最高不变量、证据纪律、人机边界、简单可靠控制与评测代谢原则 | 单个域或单个缝隙的具体技术方案对比（如 `createPortal` vs CSS、USTAR vs zip，归 `rejected/`） |

> **单次变更设计产地**：`openspec/changes/<id>/design.md` 仍然是“某一次变更发生时的完整设计推理与局部方案对比”的原点；归档后它成为冻结历史，**只有其中“今后可能被新人/新 Agent 重提并造成返工或架构破坏”的承重拒绝路线，才提升（promote）为 `openspec/rejected/<domain>.md` 里的一条 `R-NNN`**。

### 权威裁决顺序（Precedence）

1. **产品外部行为冲突**：`openspec/specs/` 胜出（若某条 `R-*` 与当前 `specs/` 矛盾，说明该 `R-*` 已被事实推翻但忘记迁入 `## Superseded`，必须开变更对齐，不可静默忽略）。
2. **准入与全仓红线冲突**：`CHARTER.md` + `openspec/policies/` 高于单域约定。
3. **架构路线与禁区冲突**：`openspec/rejected/<domain>.md` 中 Active 状态的 `R-NNN` 对所有新方案和代码改动具有**强制阻断力**——除非按第 4 节合法走完重开/推翻流程，否则禁止采用已拒绝路线。
4. **未决范围扩张冲突**：`openspec/triggers.md` 中 Active `T-NNN` 对应的能力在触发信号未观察到之前**禁止静默扩展**。
5. **衍生解释层（`docs/`）**：`docs/architecture/`、`docs/distribution/`、`docs/engineering/` 都是解释性文档，**绝不作为第二决策账本**；一旦与 `openspec/` 冲突，以 `openspec/` 为准。

---

## 3. 纪律：`openspec/rejected/` 的准入标准、编号体系与固定格式

### 3.1 准入三问（防止膨胀成流水账或第二份 `specs/`）

往 `openspec/rejected/<domain>.md` 新增一条 `R-NNN` 之前，必须**同时通过三道门**；任一不满足，就留在 `design.md` 里自然归档，**不升格**：

1. **可重犯性（Trap Test）**：半年后一个没看过本次对话的新 Agent 或维护者，是否真的很可能再次提出或踩进这条路线？（例：“用 `createPortal` / `MutationObserver` 改 Hero”、“接管 `conversation.composer` overlay”、“用 mtime 截断子会话列表”、“启用官方 Agent Teams”、“在 `docs/` 外再建 `notes/` 目录”——全都是高复发陷阱，必须收；“把变量名从 `a` 改成 `b`”或“某 bugfix 里排除的局部写法”——不是，不收。）
2. **非正向复述（Anti-Duplication Test）**：去掉 `openspec/specs/` 或 `CHARTER.md` 里已有的正向说明后，这条记录的核心增量是不是**“为什么不能走 B / 为什么绝对不能碰 X”**？如果整条都在说“我们支持 A”，**拒绝准入**。
3. **具体败因（Concrete Failure Test）**：必须写清走那条拒绝路线会触发什么**具体、可验证的破坏**（架构耦合、宿主升级断裂、第二事实源、权限/安全越界、静默丢数据、预算爆炸等），禁止写“不好/不优雅/暂不考虑”。

### 3.2 ID 体系：`R-NNN`（解决历史 `D-*` 术语碰撞）

- 采用全局单调唯一 ID **`R-001`, `R-002`, ...**（锚点 `<a id="r-001"></a>`），原因有三：
  1. **消除既有术语碰撞**：[docs/glossary.md](../../../docs/glossary.md) 已将 `D-*` 定义为推演产物 `assessment/DECISIONS.md` 的 *Decision ID*，与仓库决策号长期重名；改用 `R-*`（Rejected / Guardrail ID）后与 `T-NNN`（`openspec/triggers.md`）、`BUG-NNN`（`_backlog/bugs/`）风格完全统一，全仓零冲突。
  2. **跨域迁移稳定**：哪怕未来受控重基线调整域边界，`R-014` 仍稳定不变。
  3. **历史可溯**：由历史 `D1..D153` 提炼而来的条目在元数据里保留 `Legacy: D<n>`（可选），便于老上下文检索，但不强迫为所有 153 条正向旧记录制造空壳。
- **域划分**：固定 6 个文件，与 `openspec/CAPABILITIES.md` 的 5 个产品域 + `repo` 治理域 **1:1 门禁锁定**（新增或合并域需走受控重基线，禁止私建杂物文件）：
  - `platform`（Host/Vendor 边界、分发、部署）
  - `agent`（Preset/Skill/Scaffold 模型可见面与角色协作）
  - `run`（协议、状态机、生命周期、证据、产品门禁与兼容）
  - `artifacts`（Basis/Scenarios/Assessment/Candidate/Panel/Brief 产物契约）
  - `cockpit`（HTTP 投影与浏览器 Web UI 客户端）
  - `repo`（仓库结构、文档层、测试四层、维护三面与 OpenSpec/Backlog 流程治理）

### 3.3 单条 `R-NNN` 强制结构（厚实可读、机器可验、单卷 ≤ 35 KB）

每份 `openspec/rejected/<domain>.md` 包含三部分：`## Scope`（声明对应域，与 `CAPABILITIES.md` 对齐）、`## Active`（当前生效禁区）、`## Superseded`（1 行墓碑表）。每条 Active `R-NNN` 固定五字段：

```markdown
### <a id="r-001"></a>R-001 — <明确动词短语：拒绝什么 / 绝对不能碰什么>
- **Seam**: `host-boundary | distribution | deployment | skill | protocol | state | gate | ui | projection | testing | governance`
- **Rejected（拒绝的路线/做法）**: <把被否决的方案或禁止触碰的边界说透，让新人一眼认出“这就是我现在想干的事”>
- **Why（败因与真实代价）**: <走这条路具体会破坏什么不变量、踩什么宿主坑或造成什么系统性故障>
- **Instead（现行正路）**: <现在合法的做法指向哪份 `openspec/specs/`、`CHARTER.md` 或机制>
- **Reopen when（重开/退役条件）**: <可观察条件，关联 `T-NNN`；若属永久不变量写 `never: <invariance reason>`>
- **Origin**: `<archived-change-id>` 或 `<owning-doc>`（可选 `Legacy: D<n>`）
```

> **体积纪律**：彻底废除迫使“新增就砍旧”的 15 KB 全表压缩棘轮。改为**单域卷硬上限 ≤ 35 KB**（留足单次 `read_file` 46 KB 上限余量）；若单域逼近 30 KB，首先审查是否混入了正向 spec 或琐碎 bugfix，否则拆分域或压缩冗余描述，**绝不削短核心败因**。

---

## 4. 推翻 / 重开 / 例外处理纪律（遇到新情况想走老禁区怎么办）

任何 Active `R-NNN` 都不是“永远不能改的死规矩”，但**推翻它必须是显式、留痕、受审的工程动作**：

1. **禁止静默违背**：禁止在未声明的情况下直接采用 Active `R-NNN` 拒绝的做法，也禁止直接删掉该条目抹除历史。
2. **核对重开条件**：检查该 `R-NNN` 的 `Reopen when`（以及关联的 `openspec/triggers.md` `T-NNN`）：
   - 若条件已触发（例如 `vendor/dsh` 升级暴露了 `conversation.hero.title` 槽位，或新业务前提推翻了原假设），在 `_backlog` 卡中写明触发证据；
   - 若属于受保护面（`CHARTER.md`、状态语义、人类决策、FINAL 溯源、身份/摘要版本、`vendor/dsh` 边界、能力/域重基线），变更必须标 `class: protected` 并取得人工 `Approval`。
3. **变更内显式声明**：在 `design.md` 写明 `Supersedes: R-NNN`（并论证旧败因今天为何不再成立、新缓解措施是什么）。
4. **同提交迁入墓碑区**：在 `openspec:archive` 同一次收尾中，把该 `R-NNN` 从所属域文件的 `## Active` 移至 `## Superseded` 表格（1 行保留：`R-NNN | 原拒绝路线 | superseded by <change-id> (<date>): <新条件/替代去向>`），**ID 永久不再复用**。

---

## 5. 流程接入纪律（`_backlog` + `openspec` 事前防犯错闭环）

把“看禁区、守红线、沉新坑”嵌入已有主干命令，不增加平行流程：

| 流程节点 | 责任人 / 工具 | 必须执行的纪律动作 | 强制强度 |
|---|---|---|---|
| **1. `_backlog` 推敲 / 诊断**（`推敲中→待落地`、`调查中→修就绪`） | 作者 + `probes/analyze/<rejected>`（`pnpm openspec:rejected --domain <d>`）+ `tools/backlog/move.mjs` | 动手定方案前先查触及域的 `openspec/rejected/<domain>.md` 与 `openspec/triggers.md`；在 issue `## 方案与取舍` 或 bug `## 根因` 中标注核对结论（遵守哪些 `R-*` / 无冲突）。`backlog:move` 就绪时如未见 `R-*` 或显式 `none` 核对痕迹，输出**非阻断提醒**与查询命令。 | 模板引导 + 就绪提醒（不阻塞小修） |
| **2. `openspec:new` 建变更** | `tools/openspec/new-change.mjs` | 按 `--domain` / `--conforms-to` / capability 自动读取对应 `openspec/rejected/<domain>.md` 的全部 Active `R-*` 标题与禁区要点 + 相关 Active `T-*`，直接打印在创建输出里。 | 自动事前注入 |
| **3. 编写 `design.md`** | `openspec/schemas/bizsim/templates/design.md` | 新增两个轻量固定槽位：<br>• `Checked rejected: R-..., ... | none: <checked domain(s)>`（以及可选 `Supersedes: R-...`）；<br>• `## Alternatives` 末尾：`Promote to openspec/rejected/: yes (<domain>: <route>) | no (<why local-only>)`。 | `x-schema-rev: 4` 硬检查 |
| **4. `openspec:check` & `openspec:archive`** | `checks/gates/<rejected>` + `checks/gates/openspec.mjs` + `tools/openspec/archive-change.mjs` | 硬校验：<br>1) 6 域文件与 `CAPABILITIES.md` 5 域 + `repo` 1:1 对齐，单卷 ≤ 35 KB，全局 `R-NNN` 单调唯一，五字段非空非占位；<br>2) `design.md` 引用的每个 `R-NNN` 均须存在且为 Active（引用已 `Superseded` 报错并给出替代线索）；<br>3) 若声明 `Promote to openspec/rejected/: yes (...)`，归档前必须已在对应域文件落位；<br>4) `docs/reference/decisions.md` 与 `decision-homes.md` 禁止复活（`surface-redirects.md` 登记退役重定向）。 | 红灯硬门禁 |

### 关于 `class: protected` 审批锚点的平滑演进（退役 `docs/reference/decisions.md` 后）

- 历史上 `class: protected` 要求 `Approval.decision_id: D<n>` 解析到 `docs/reference/decisions.md` Active 表；共 16 个已归档 `protected` 提案采用该格式。
- 按 D51（v1 归档不回溯重判）先例，在 `x-schema-rev: 4` 划清边界：
  - **已归档的 v1/v2/v3 变更冻结不改写**；
  - **新的 `x-schema-rev: 4` `protected` 变更**：`Approval` 保留 `approver: human: <name>`、`date`、`decision: approved`、`conditions`，将 `decision_id: D<n>` 替换为 `rejected_impact: R-NNN... | none: <reason>`（人批本身直接锚定在该 `protected` 变更上；若同时确立或推翻了拒绝路线，则指向对应 `R-NNN`）。

---

## 6. 必须同步更新的宪法与常驻载体清单（防离开上下文失忆）

落地时必须一次性同步以下全部载体，确保未来任何新 Agent 从根 `AGENTS.md` 进入就能天然遵守新纪律、零残留旧指引：

1. **顶层宪法与路由**：
   - `CHARTER.md`（更新 §7 / §8 或确立四格单权威不变量与检测器指向，明确禁止在 `openspec/` 外另立平行决策账本）
   - `AGENTS.md`（入口表与 `No notes layer` / `Layout & workflow` 规则移除 `docs/reference/decisions.md` 写行指引，改为指向 `openspec/rejected/` 与 `pnpm openspec:rejected`）
   - `CONTEXT-MAP.md`、`docs/README.md`、`docs/glossary.md`（更新分层表、移除 `decisions.md` 引用、在术语表注册 `R-*` 与 `openspec/rejected/`）
2. **OpenSpec 控制面**：
   - `openspec/rejected/<README>.md`（首屏宪法：四格分工、准入三问、五字段模板、推翻协议）
   - `openspec/AGENTS.md`、`openspec/config.yaml`、`openspec/schemas/bizsim/schema.yaml`、`openspec/schemas/bizsim/templates/{proposal,design}.md`、`openspec/CAPABILITIES.md`
   - `openspec/policies/simple-reliable-control.md`（明确单事实源包含“禁止与 `openspec/` 平行维护第二套决策台账”）
   - `openspec/methods/issues-to-openspec.md`、`openspec/methods/bug-fix.md`
   - `openspec/changes/archive/STATUS.md`（20 条 `Superseded` 行的替代指针从失效 `D-*` 更新为现行 `specs/` / `R-*` / 归档 change ID）与 `tools/openspec/archive-index.mjs`（切换读取 `openspec/rejected/`）
3. **Backlog 入口**：
   - `_backlog/AGENTS.md`、`_backlog/issues/README.md`、`tools/backlog/templates/{issue,bug}.md`、`tools/backlog/move.mjs`
4. **门禁、退役重定向与测试**：
   - 退役 `docs/reference/decisions.md`、`docs/reference/decision-homes.md`、`checks/gates/ledger-routing.mjs`（在 `docs/reference/surface-redirects.md` 登记退役重定向，同步更新 `checks/gates/index.mjs`、`checks/gates/archive-status.mjs`、`checks/gates/openspec.mjs`、`checks/terms.mjs`、`checks/README.md` 及 24 个引用旧 `D-*` 的活跃文档/脚本）
   - 更新 `tests/contracts/{doc-contract,doc-structure,archive-authority,authority}.spec.mjs` 与新建 `tests/checks/gates/<rejected>.test.mjs`（含完整真红→真绿负向用例）
