---
topic: adr-thickness-and-guardrails
intent: 时点挖掘报告：对历史 D1–D153 做全量统计、出处分类与信息流失实证，明确历史存量如何低成本承接
---

# 历史 ADR 挖掘（D1–D153）：流失实证、出处分布与承接盘点

> 采样基线：HEAD (`0100d106` 之后工作树)，对比 `687b7dc7~1`（2026-11-15 `decision-ledger-routing` 压缩前最后一版旧台账 `687b7dc7~1:docs/decisions.md`）。

## 1. 量化实证：决策账本是如何被“压瘦”的

通过对比 `687b7dc7~1:docs/decisions.md` 与当前 [docs/reference/decisions.md](../../../docs/reference/decisions.md) 及 [docs/reference/decision-homes.md](../../../docs/reference/decision-homes.md)：

| 指标 | 压缩前 (`687b7dc7~1`) | 当前 HEAD | 变化 |
|---|---|---|---|
| 总条目数 | 139 条 | **153 条**（137 Active + 16 Superseded/Void） | +14 条 |
| 主表文件大小 | 64,630 B（超出 46,080 B 工具单次读上限） | **15,337 B**（+ `decision-homes.md` 14,832 B） | 拆分两文件 |
| 门禁预算线 | 无字节门禁 | `TARGET_BYTES = 15,360` / `MAX_BYTES = 20,480` | 距警告线仅剩 **23 B** |
| 单条平均长度 | **389 字符**（Decision + Why/where 合并） | **40 字符**（仅 One-line decision） | **缩水 ~90%** |

### 零和压缩恶性循环的直接证据

在最近两次涉及决策账本的提交中，可以清晰看到“新增一条新决策、必须回去削短十几条旧决策”的现象：

- **Commit `6c481bb9`（2026-11-30）**：提交说明直接写明 `trim decisions budget`，一次性压缩了 `D77`–`D148` 中数十条的表述（如把 `D148` 的 `"Explore E2E at the top; demote permanent defense to cheapest real DSH seam"` 削成 `"Explore E2E top; demote defense to real DSH seam"`）。
- **Commit `0100d106`（2026-12-03）**：为了新增 `D153`（42 字符），同时修改了 **19 条既有 Active 决策**（`D97, D112–D120, D131, D143–D144, D146–D149, D151–D152`），删掉了诸如 `D147` 里的 `Cordis`、`D151` 里的 `profile/`、`D97` 里的 `if missing`、`D144` 里的 `once`、`D149` 里的 `rung`、`D146` 里的 `triggers` 等关键限定词。

**典型流失案例对比：**

| ID | 当前 HEAD（40 字级） | 压缩前原文 / 原归档 `design.md` 里真实存在的“肉与禁区” |
|---|---|---|
| `D100` | `Official Agent Teams refused; no AT rows` | 原表含 300+ 字完整技术原因：官方 `agent-team-profile` 插入同 ID 行且**额外禁用 `tool-subagent*`**，会直接破坏本包 panelist/validator 预设；且**无法 hook 安装时机**，故只能在 `setup`/`doctor`/`start` 共享谓词上做互斥拒绝。 |
| `D40` | `No selector; Decision tab sole path` | 原表写明原因与禁区：因 `ConversationBinding.activate` 不切换壳层视图，假快捷方式比入口更糟，**禁止隐藏 DOM 点击或加 header action**。 |
| `D19` | `Brief v1; advisory/retro trigger-gated` | 原表写明 3 个显式 Non-goals 及各自唯一合法重开触发器（`T-007`/`T-008`/`T-009`），**禁止做隐藏模式或第二类输出**。 |
| `D153` | `Hero uses conversation.hero.brand.mark + CSS` | `2026-12-03-cockpit-hero-brand-headline/design.md` 里记录了 3 条明确淘汰方案（`createPortal`、`::after` 伪元素、`ctx.locale` 私有字典补丁 / `MutationObserver`）、两条不可碰约束（不动 `vendor/dsh/` 与 `document.title`）以及明确退役触发器（上游提供 `conversation.hero.title` 时退场）——但在索引里只剩 42 字结论。 |

---

## 2. 全量 153 条决策的出处（Home）分布盘点

对 [docs/reference/decision-homes.md](../../../docs/reference/decision-homes.md) 做全量解析后，137 条 Active 与 16 条 Retired 决策的分布如下：

### 2.1 Active 决策（137 条）按 Home 类型分群

1. **群组 A1：指向带 `design.md` 的归档 Change（87 条）**
   - 这 87 条（分布在 90 个有 `design.md` 的归档目录中）**本身就有高质量“肉”**：几乎全部包含 `## Context`、`## Decisions`、`## Alternatives`（淘汰路线与败因），且对应 `proposal.md` 包含 `- 明确不做：`。
   - **现状问题**：被两跳隐藏在 `openspec/changes/archive/` 深处，按域横切阅读极不方便，且其中部分条目后来被 [STATUS.md](../../../openspec/changes/archive/STATUS.md) 标为 `partial` / `amended`（共有 20 条变更记录在 `STATUS.md` 的 Superseded or amended 表中），散读极易读到已过时的局部条款。

2. **群组 A2：指向归档 `INDEX.md`（2 条：`D49`, `D50`）**
   - `D49`（<=2 capabilities / <=4 A+M requirements）与 `D50`（`INDEX.md` 由 `openspec:index` 生成）在 `687b7dc7~1` 原表中有详细数据依据（archive p90 统计与手写 README 失效原因），但当前 Home 仅指向生成索引 `INDEX.md`，原依据文本在 HEAD 中不可见。

3. **群组 B：不指向归档 Change 的 Active 决策（48 条）**
   - 这 48 条指向 `docs/*`（27 条）、`openspec/specs/*`（16 条）、`CHARTER.md`（2 条）、`openspec/` 其他治理文档（4 条）及源码/脚本/清单（若干）。
   - **关键发现**：其中 **44 条**连 `openspec/changes/archive/INDEX.md` 的 `Related D` 列都没有命中！
   - 按“压缩前原文可恢复性”再拆分：
     - **B1（38 条，D1–D139 时代遗留）**：虽然 HEAD 里只剩 ~40 字，但在 `git show 687b7dc7~1:docs/decisions.md` 里**有完整原文与 Why/拒绝原因**，可以直接无损找回。
     - **B2（10 条，D141–D150，路由改造后新增）**：当时为了不爆 15KB 预算直接写成了短行，且没有经过 `design.md` 沉淀长文。其中：
       - `D142` 指向 `checks/gates/surface.mjs`（源码而非推理文档）
       - `D144` 指向 `packages/bizsim-pack/src/host/credentials.mjs`（源码；实际源头记录在归档缺陷卡 `BUG-095`）
       - `D147` 指向 `packages/bizsim-pack/src/host/default-workspace.mjs`（源码；**注意：实际上 `openspec/changes/archive/2026-11-28-default-bsim-workspace/design.md` 存在完整设计文，是 Home 链接指偏了**）
       - `D150` 指向 `openspec/CAPABILITIES.md`（导航表；而它的完整诊断与治理推理实际上在 `_backlog/_archive/research/2026-11-30-openspec-specs-truth-and-governance/` 里）。

### 2.2 Superseded / Void 决策（16 条）

- **12 条被替代**：`D4 -> D115`, `D20 -> D89/D90`, `D31 -> D84`, `D36 -> D90`, `D42 -> D65/D117`, `D43 -> D90`, `D67 -> D89/D90`, `D71 -> D89/D90`, `D88 -> D145`, `D105 -> D108`, `D106 -> D107`, `D140 -> D141`。
- **4 条彻底作废（`void:`）**：`D63`（`setup --from-tarball` 拒绝）、`D66`（0.4.0 前旧 profile 写入方式移除）、`D80`（独立 `新建推演` 表单入口废弃，注：`decision-homes.md#d80` 漏写了 `superseded by #d145` 字样）、`D91`（`--profile-mode` 废弃）。
- **价值点**：这 16 条不需要写成独立大 ADR，但它们的**“死因一句话（反例）”**非常有防错价值（防止后人又把 `新建推演` 表单、`setup --from-tarball`、`BSIM_CASES` 环境变量、混合 `checks/` 目录或缓存 smoke 报告重新发明一遍）。

---

## 3. 历史承接方案（单一事实源原则：分流毕业 + 提炼真实禁区）

结合 `openspec/` 全量盘点结论（见 [2026-12-04-openspec-excavation-and-constitution.md](2026-12-04-openspec-excavation-and-constitution.md)），**不再把 153 条历史决策全量重写成 6 卷“正向+负向混合 ADR”**（否则会与 `openspec/specs/`、`CHARTER.md`、`openspec/policies/` 形成严重双源维护），而是按“去向分流、只提炼真实拒绝路线与禁区”三批承接：

| 批次 | 范围 | 方法 | 产出与验收 |
|---|---|---|---|
| **Batch 1：历史分流审计与机抽候选** | 全量 153 条 `D-*` + 11 月 16 日至今 42 个未登记 `D-*` 的非 bug 归档变更 | 用一次性审计脚本（不留仓库垃圾）把 153 条 `D-*` 分成三类：<br>1. **已毕业正向产品规约**（已在 `openspec/specs/` 有条款且无额外高复发拒绝路线）→ 标记毕业，不重复搬运；<br>2. **已毕业正向仓库治理规则**（已在 `CHARTER.md` / `openspec/policies/` / `openspec/methods/` / `docs/engineering/` 有主）→ 核实宿主存在，不重复搬运；<br>3. **含真实拒绝路线/永久禁区/淘汰方案的条目**（从 `687b7dc7~1` 原文 + 90 个归档 `design.md` `Alternatives` + 16 条 `Superseded/Void` + 近期 42 个未记 `D-*` 的非 bug 归档如 `concierge-intake` / `bounded-child-discovery` 抽取）→ 进入 `openspec/rejected/<domain>.md` 候选池（附 `Legacy: D<n>`）。 | 153 条去向 100% 清点（无静默丢失），同时把 11 月中旬后漏记的真实拒绝路线一并打捞归位。 |
| **Batch 2：6 域首版 `openspec/rejected/` 人工精修** | 预计收敛出 ~40–65 条高含金量 Active `R-NNN`（按 6 域分布，每卷 5–18 KB） | 严格过“准入三问”（可重犯性 + 非正向复述 + 具体败因），优先打透 4 个高危产品域（`platform` Host/Vendor、`run` 协议/状态、`artifacts` 语法/门禁、`cockpit` 槽位/客户端）与 `repo` 治理域（如禁 `notes/`、禁 `fix: direct`、禁混合维护面动词、禁把 repo lint 混入 `specs/`）；每条写清五字段（`Seam / Rejected / Why / Instead / Reopen when / Origin`），并修正 `D147`/`D80` 历史链接误差。 | 6 域 `openspec/rejected/<domain>.md` 全部 ≤ 35 KB，通过新门禁 `checks/gates/<rejected>.mjs` 与人工可读性复核。 |
| **Batch 3：原子退役旧账本与引用收口** | `docs/reference/decisions.md`、`decision-homes.md`、`STATUS.md`、24 个活跃引用文件、16 个历史 `protected` 提案 | 1. 退役 `docs/reference/decisions.md`、`decision-homes.md` 与 `checks/gates/ledger-routing.mjs`，登记到 `docs/reference/surface-redirects.md`；<br>2. 更新 `STATUS.md` 20 条替代指针与 24 个活跃文档/脚本引用指向现行 `openspec/specs/` / `openspec/rejected/` / `CHARTER.md`；<br>3. 462 个冻结归档目录与 16 个旧 `protected` `Approval.decision_id` 按 D51 先例冻结不改写。 | 零双源、零断链，`pnpm verify` + `pnpm test` + `pnpm openspec:check` 全绿。 |
