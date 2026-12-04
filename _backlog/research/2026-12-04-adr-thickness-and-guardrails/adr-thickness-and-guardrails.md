---
topic: adr-thickness-and-guardrails
intent: 主分析（定性版）：否定“在 docs/reference/ 再建平行厚 ADR”的初稿方案，确立“openspec 四格单权威（引入 openspec/rejected/）+ 退役 docs/reference/decisions.md + 历史提炼承接 + 流程事前防错”的最终架构
---

# ADR 厚实化与负向约束护栏：收归 `openspec/rejected/`、退役 `decisions.md`、事前防错

## 1. 问题重述与核心转折

最初观察到 [docs/reference/decisions.md](../../../docs/reference/decisions.md) 的三个痛点：
1. **太瘦、两跳难读**：受 `checks/gates/ledger-routing.mjs` 的 `TARGET_BYTES = 15,360` 预算棘轮挤压（当前 15,337 字节，仅剩 23 字节余量），137 条 Active 决策平均只剩 40 字符，新增一条就得回头砍旧条关键字（实证见 [2026-12-04-historical-excavation.md](2026-12-04-historical-excavation.md)）。
2. **缺少“明确拒绝不做 / 绝对不能碰”与“未决留白”的护栏视图**：大量真实淘汰路线散落在归档 `design.md` 里。
3. **在 `_backlog` 与 `openspec` 中只是事后记账，未做事前防犯错**。

### 关键转折：挖穿 `openspec/` 后，排除了“在 `docs/reference/` 再建 6 卷厚 ADR”的方案

在进一步对 `openspec/` 做全量盘点后（详见 [2026-12-04-openspec-excavation-and-constitution.md](2026-12-04-openspec-excavation-and-constitution.md)），发现 **153 条历史 `D-*` 中 119 条（77.8%）原本就指向 `openspec/`**，且外指的 14 条产品级 Active `D-*` 抽查 13/13 已全部落入 `openspec/specs/`；同时 `openspec/` 内部已经天然具备：
- `openspec/specs/`（17 文件、142 KB、152 条 Requirement 中 60% 自带负向条款）：**做什么 + 运行时 fail-closed**；
- `openspec/policies/`（4 文件，被历史提案触发 213 次）：**跨切面常驻准入原则**；
- `openspec/triggers.md`（31 条，18 条自带负向禁令）：**故意未决 / 暂缓与重开条件**；
- `openspec/changes/archive/`（462 个归档目录，100% 带 `Decisions` + 实质 `Alternatives` + `明确不做`）：**变更级设计推理产地**。

而且实证显示：**11 月 15 日压紧 `decisions.md` 预算之后，51 个非 bug 变更里已有 42 个（82%）干脆不再登记 `D-*`**——只要决策台账独立挂在 `docs/reference/`、与 `openspec/` 两头分治，双源漂移就不可避免。

真正缺失的只有一件事：**`openspec/specs/` 天生只说“做什么”，很难也不应该在里头写“我们明确拒绝不用的架构方案和败因”**。只要在 `openspec/` 内部补齐这一格（`openspec/rejected/`），整个契约与禁区护栏就在 `openspec/` 一侧闭环，**不再需要独立的 `docs/reference/decisions.md` 与 `docs/reference/decision-homes.md`**。

---

## 2. 备选方案对比（含推翻的初稿方案）

| 方案 | 做法 | 结论与真实败因 |
|---|---|---|
| **A. 放宽 `docs/reference/decisions.md` 单文件上限** | 扩到 80–150 KB 写厚正文 | **淘汰**：重演 64 KB 击穿 46 KB 工具读取上限的旧故障，且仍是独立于 `openspec/` 的第二事实源。 |
| **B. 153 个独立 `adr/D001.md` 碎片文件** | 一条一文件 | **淘汰**：文件碎片化，按域审查时读取成本极高，且仍双写 `specs/` 已有内容。 |
| **C. 在 `docs/reference/` 建 6 卷厚 ADR（初稿）** | 保留 `decisions.md` 索引 + `docs/reference/` 下 6 卷厚正文 | **淘汰（复盘推翻）**：会把 `openspec/specs/`（做什么）、`policies/`（大原则）、`triggers.md`（未决）和 `design.md`（取舍）在 `docs/` 里全量手抄第二遍，直接违背 `openspec/policies/simple-reliable-control.md` 与 `CHARTER.md` §8，必然走向双源腐烂。 |
| **D1. 放在 `openspec/specs/<domain>/REJECTED.md`** | 贴着 5 个产品域放 | **淘汰**：虽然上游 `@fission-ai/openspec` `spec-discovery.js` 仅扫描 `spec.md`，但 `repo` 仓库治理域不在 `specs/` 下（D150 已清出），造成产品/治理不对称，且打破 `specs/` 纯规约目录洁癖。 |
| **D2. 合入 `openspec/policies/`** | 放进现有 4 份高阶政策目录 | **淘汰**：把具体技术淘汰路线（如 `createPortal`、`conversation.composer` overlay、mtime 截断）塞进 6.6 KB 高阶宪法目录，会稀释准入原则清晰度。 |
| **E. `openspec/rejected/<domain>.md` + 退役 `docs/reference/decisions.md`（定案）** | 与 `specs/`、`policies/`、`triggers.md` 平级建立 `openspec/rejected/`（6 域：`platform / agent / run / artifacts / cockpit / repo`），统一使用 `R-NNN` ID；只收“拒绝不用的方案与禁区 + 败因 + 重开条件”；同步退役 `docs/reference/decisions.md` 与 `decision-homes.md` | **采用**：`openspec/` 四格完全闭环零重叠；对上游 `@fission-ai/openspec` CLI 零冲突；彻底消灭 `docs/` 与 `openspec/` 双源维护；用 `R-NNN` 顺手消除 `D-*` 与推演产物 `assessment/DECISIONS.md` 的术语碰撞；单卷 ≤ 35 KB，单次 `read_file` 吃透整域禁区。 |

---

## 3. 目标体系（纪律、宪法与原则摘要）

完整可独立执行的宪法、准入三问、五字段格式、推翻重开协议、`_backlog`/`openspec` 接入点与全仓载体同步清单见 [2026-12-04-openspec-excavation-and-constitution.md](2026-12-04-openspec-excavation-and-constitution.md)（§2–§6），此处收敛核心原则：

1. **四格单权威（`openspec/` 内闭环）**：
   - `openspec/specs/` = **做什么**（WHAT + 运行时拒绝）
   - `openspec/rejected/<domain>.md` = **拒绝不做**（淘汰的路线、禁碰架构边界、败因与重开条件）
   - `openspec/triggers.md` = **暂缓未决**（故意没定 + 观察到什么信号才能重开 + 期间禁令）
   - `openspec/policies/` + `CHARTER.md` = **跨切面大宪法**（全仓最高不变量与准入原则）
2. **严控准入（三道门）**：只收同时满足**可重犯性（Trap Test）+ 非正向复述（Anti-Duplication Test）+ 具体可验证败因（Concrete Failure Test）**的承重拒绝路线；普通正向 spec 变更与琐碎 bugfix 实现细节**绝不升格**，自然留在归档 `design.md`。
3. **显式推翻协议**：任何 Active `R-NNN` 不允许静默违背或直接删除；重开必须在 `design.md` 声明 `Supersedes: R-NNN`（受保护面走 `class: protected` 人工审批），归档同提交移入同域文件 `## Superseded` 1 行墓碑表，ID 永久不复用。
4. **事前接入，不做形式主义**：
   - `probes/analyze/<rejected>` 提供只读按域查询（`pnpm openspec:rejected --domain <d>`）；
   - `tools/openspec/new-change.mjs` 建变更时自动打印对应域 Active `R-*` 与 `T-*`；
   - `design.md` 模板加入 `Checked rejected:` 与 `Promote to openspec/rejected/:` 两个极简锚点；
   - `tools/backlog/move.mjs` 在进 `待落地` / `修就绪` 时做非阻断核对提醒；
   - `checks/gates/<rejected>` + `checks/gates/openspec.mjs`（`x-schema-rev: 4`）硬校验 6 域对齐、单卷 ≤ 35 KB、Active 引用有效性与声明升格落位。
5. **平滑退役 `docs/reference/decisions.md`**：
   - 历史已归档的 v1/v2/v3 变更与 16 个旧 `protected` `Approval.decision_id: D<n>` 冻结不回溯重判（沿用 D51 边界先例）；
   - 新 `x-schema-rev: 4` 的 `protected` 变更由人批直接锚定在变更自身 `Approval` 上，并以 `rejected_impact: R-NNN | none: <reason>` 替代 `decision_id: D<n>`；
   - `docs/reference/decisions.md` 与 `decision-homes.md` 退役并登记在 `docs/reference/surface-redirects.md`，门禁禁止复活第二决策台账。

---

## 4. 历史存量怎么办：不是“153 条全量重抄”，而是“按去向分流 + 提炼真实禁区”

对历史 `D1..D153` 与近期 42 个未登记 `D-*` 的非 bug 归档变更，按“单一事实源”原则一次分流消化（明细见 [2026-12-04-historical-excavation.md](2026-12-04-historical-excavation.md) §3）：

1. **正向已落规约的旧 `D-*`（多数产品类条目）→ 正式毕业，不再重复抄写**：它们已是 `openspec/specs/` 的规范条款，只在确有“高复发淘汰路线/禁区”时才提炼其负向部分进 `openspec/rejected/<domain>.md`（附 `Legacy: D<n>`）。
2. **正向仓库治理类旧 `D-*` → 留在既有权威宿主**：`CHARTER.md`、`openspec/policies/`、`openspec/methods/`、`docs/engineering/` 已承载正向规则；只把其中明确否决的工程路线（如 `D6` 禁 `notes/`、`D103` 不做重型重写/运行时优先、`D127/D129` 禁按目录混放测试、`D137` 退役 `fix: direct`、`D141` 禁混合 `checks/` 动词、`D150` 禁把 repo lint 混入 `specs/`）提炼进 `openspec/rejected/<repo>.md`。
3. **16 条 `Superseded / Void` 与近期 42 个未记 `D-*` 的承重归档 `Alternatives` → 精准打捞**：例如 `D80`（拒绝独立新建推演表单）、`D63`（拒绝 `setup --from-tarball`）、`D100`（拒绝官方 Agent Teams）、`D153`（拒绝 `createPortal` / `MutationObserver`）、`2026-12-04-concierge-intake-ui-and-lead-triage`（拒绝接管 `conversation.composer` overlay 与影子 What-If 弹窗）、`2026-12-02-bounded-child-discovery`（拒绝 mtime 截断与升格 `state.subagents`）——全部进入 `openspec/rejected/<domain>.md`，立刻形成全仓首版高含金量防错护栏。

---

## 5. 可证伪点与止损边界

1. **防膨胀底线**：若任一域 `openspec/rejected/<domain>.md` 逼近 30 KB（硬上限 35 KB），说明准入三问失守、混入了正向 spec 或琐碎 bugfix，必须先清退非承重项而非放宽字节上限。
2. **防双源底线**：若未来任何载体重新出现“手工记录正向决策列表”，或同一约束既在 `specs/` 又在 `rejected/` 逐字复述，`checks/gates/<rejected>` 与代码评审必须直接拒绝。
3. **防形式主义底线**：若 `Checked rejected:` 与 `Promote to openspec/rejected/:` 导致普通小 bugfix 充斥无意义复制粘贴，应保持 `backlog:move` 提醒非阻断，并仅对非 `skip_specs` 或触及受护缝隙（`gate|protocol|state|host-boundary|ui|distribution`）的变更执行强核对。
