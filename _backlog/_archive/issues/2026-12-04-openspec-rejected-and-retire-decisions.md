---
status: 已结
opened: 2026-12-04
type: Task
review: user
reviewed: 2026-12-04
reviewer: human:user
review_note: User-authorized full owner landing (1/2 + 2/2). AC1: CHARTER.md, AGENTS.md, CONTEXT-MAP.md, docs/README.md, docs/glossary.md, openspec/AGENTS.md, openspec/config.yaml, openspec/policies/simple-reliable-control.md, openspec/schemas/bizsim/schema.yaml, openspec/CAPABILITIES.md, openspec/methods/{issues-to-openspec,bug-fix}.md, _backlog/AGENTS.md, _backlog/issues/README.md, and openspec/rejected/README.md synced; AC2: openspec/rejected/{platform,agent,run,artifacts,cockpit,repo}.md (R-001..R-058, <=14KB each) populated from D1..D153 + retired anti-examples + recent unindexed Alternatives; AC3: retired decisions.md, decision-homes.md, and checks/gates/ledger-routing.mjs with docs/reference/surface-redirects.md, STATUS.md, archive-index.mjs, docs-links.mjs, and checks/terms.mjs updated; AC4: checks/gates/rejected.mjs + 16 negative/edge tests in tests/checks/gates/rejected.test.mjs + openspec validate --all --strict (18/18 PASS); AC5: protected Approval.rejected_impact in checks/gates/openspec.mjs + 470/470 archive audit PASS; AC6: probes/analyze/rejected.mjs (pnpm openspec:rejected) + tools/openspec/new-change.mjs auto-briefing registered under probes/analyze/ (surfaces.md, probes/README.md, probes/analyze/README.md); AC7: tools/backlog/{templates/issue.md,templates/bug.md,move.mjs} advisory + x-schema-rev 4 designRejectedErrors in checks/gates/openspec.mjs & tools/openspec/archive-change.mjs + 10 tests in tests/checks/openspec/rejected-workflow.test.mjs; AC8: pnpm verify -- --strict-warnings (23/23 PASS), pnpm test (235 suites, 2262 cases PASS), pnpm openspec:check, pnpm openspec:audit --strict, openspec validate --all --strict all PASS.
---

# Issue: 建立 openspec/rejected 四格单权威护栏并退役 docs/reference/decisions.md

> 来源研究：[_backlog/research/2026-12-04-adr-thickness-and-guardrails/README.md](../research/2026-12-04-adr-thickness-and-guardrails/README.md)

## 问题与期望结果

### 问题
1. **双源割裂与预算零和腐蚀**：现行 retired `decisions.md`（15,337 B，距 `TARGET_BYTES = 15,360` 仅剩 23 B）把 137 条 Active 决策压成平均 40 字符的电报体，新增一条被迫回头削短十几条旧条关键字；同时与 `openspec/`（17 份 `specs/`、4 份 `policies/`、`triggers.md`、462 个归档 `design.md`）两头分治——实测 153 条历史 `D-*` 中 77.8% 本就指向 `openspec/`，而 11 月 16 日后 51 个非 bug 变更里已有 42 个（82%）干脆跳过 `decisions.md`，导致大量“已毙掉的方案与绝对禁区”沉没在 462 个归档目录里。
2. **`openspec/` 缺“拒绝不做”一格**：`openspec/specs/` 负责“系统做什么（WHAT）及运行时 fail-closed”，天生且按规则禁止承载“我们讨论过但明确拒绝不用的架构路线及败因”。
3. **只做“事后记账”、不做“事前防犯错”**：`_backlog` 推敲、定性、`openspec:new` 建变更、`design.md` 编写与 `openspec:check` / `openspec:archive` 均未按域把既定禁区端到操作者眼前并做闭环校验。

### 期望结果
- 在 `openspec/` 下确立**四格单权威闭环**（`specs/` 做什么 + `rejected/` 拒绝做什么 + `triggers.md` 暂缓未决 + `policies/`/`CHARTER.md` 跨切面大宪法），彻底**退役** `decisions.md` (retired) 与 `decision-homes.md` (retired)，消除一切跨目录双源维护。
- 将完整的**宪法、准入纪律、五字段格式、推翻重开协议与流程防错机制**固化进 `CHARTER.md`、`openspec/` 控制面、门禁与工具，保证任何离开本上下文的新 Agent 或维护者遇到“该记在哪 / 要不要记 / 想推翻怎么办 / 怎么防重踩坑”都有唯一、无歧义、可机检的答案。

## 当前情况

- 已完成研究题 [2026-12-04-adr-thickness-and-guardrails](../research/2026-12-04-adr-thickness-and-guardrails/README.md) 的全量实测挖掘：
  - 盘点 `D1..D153` 与 `687b7dc7~1` 压缩前原文（[2026-12-04-historical-excavation.md](../research/2026-12-04-adr-thickness-and-guardrails/2026-12-04-historical-excavation.md)）；
  - 盘点 `openspec/` 全部 6 类既有载体并实读 `@fission-ai/openspec` 2.1.1 源码确认 `openspec/rejected/` 与上游 CLI 零冲突（[2026-12-04-openspec-excavation-and-constitution.md](../research/2026-12-04-adr-thickness-and-guardrails/2026-12-04-openspec-excavation-and-constitution.md)）；
  - 盘点 42 个引用 `decisions.md` / `decision-homes.md` / `ledger-routing` 的活跃文件、24 个直接引用 `D-*` 的活跃文档/脚本与 16 个历史 `protected` `Approval.decision_id` 提案（[2026-12-04-workflow-and-gate-audit.md](../research/2026-12-04-adr-thickness-and-guardrails/2026-12-04-workflow-and-gate-audit.md)）。
- 不触及任何运行时产品代码（`packages/bizsim-pack/**` 零行为变更，纯治理/门禁/工具/文档体系升级）。

## 未决问题

none: 四格权威边界、目录落点（`openspec/rejected/`）、编号体系（`R-NNN`）、历史分流规则、`protected` 审批过渡（`x-schema-rev: 4`）及两变更切分均已在研究题定性；仅保留实施过程中的两处人工把关点：1) Change 1 属 `class: protected`（改 `CHARTER.md`、退役 `decisions.md`、升级 `Approval` 锚点），apply 前需补齐人类 `Approval` 并以 `review: user` 验收；2) 历史提炼的首版高危域 `R-NNN` 文案由人复核定稿。

## 下一步

1. 通过 `pnpm openspec:new openspec-rejected-constitution-and-migration --issue 2026-12-04-openspec-rejected-and-retire-decisions --no-spec` 创建 Change 1（`class: protected`），取得人类 `Approval` 后落地 `openspec/rejected/`、宪法与门禁迁移并原子退役 `decisions.md` (retired) 与 `decision-homes.md` (retired)。
2. Change 1 归档并 `pnpm verify` + `pnpm test` 全绿后，通过 `pnpm openspec:new openspec-rejected-workflow-guardrails --issue 2026-12-04-openspec-rejected-and-retire-decisions --no-spec` 创建 Change 2，落地 `pnpm openspec:rejected` 查询面与 `_backlog` / `openspec` 全链路事前防犯错挂钩（`x-schema-rev: 4`）。

## 方案与取舍

### 一、已淘汰的备选方案（为什么不走它们）
- **淘汰 A（放宽 `decisions.md` (retired) 单文件上限）**：重演 64 KB 击穿 46 KB 读取上限故障，且仍是平行第二源。
- **淘汰 B（在 `docs/reference/` 建 6 卷厚 ADR）**：把 `openspec/specs/`、`policies/`、`triggers.md` 与 `design.md` 手抄第二遍，违背 `openspec/policies/simple-reliable-control.md` 与 `CHARTER.md` §8，必然双源腐烂。
- **淘汰 C（放 `openspec/specs/<domain>/REJECTED.md` 或并入 `openspec/policies/`）**：前者缺少 `repo` 治理域且破坏 `specs/` 纯规约目录洁癖；后者会用几十条具体技术淘汰路线稀释 6.6 KB 高阶宪法目录。

### 二、定案宪法与原则（独立于对话上下文的唯一执行口径）

#### 1. `openspec/` 四格单权威与裁决顺序
1. `openspec/specs/<domain>/<cap>/spec.md` — **做什么（What）**：当前外部可观察产品行为与运行时 fail-closed 拒绝边界。**冲突裁决：产品行为永远以 `specs/` 为最高权威**。
2. `openspec/rejected/<domain>.md`（6 域与 `openspec/CAPABILITIES.md` 5 域 + `repo` 1:1 对齐：`platform`, `agent`, `run`, `artifacts`, `cockpit`, `repo`）— **拒绝不做（Rejected）**：已评估并明确否决的路线、永久禁碰的架构边界、具体败因与重开条件。**绝不复述 `specs/` 已有的正向能力**。
3. `openspec/triggers.md` — **暂缓未决（Deferred）**：故意未决的范围、可观察重开信号（`T-NNN`）与触发前的临时禁令；未触发前禁止静默扩scope。
4. `CHARTER.md` + `openspec/policies/*.md` — **跨切面大宪法（Policies & Charter）**：全仓最高不变量与跨所有域的准入原则，高于单域约定。
5. `openspec/changes/<id>/design.md` — **单次变更设计产地**：承载局部取舍与实现权衡，归档后为冻结历史；只有通过“准入三问”的承重拒绝路线才升格进 `openspec/rejected/<domain>.md`。
6. `docs/`（`architecture/`, `distribution/`, `engineering/`, `reference/`）— **纯衍生解释与查表层**：绝不承载平行决策台账；与 `openspec/` 冲突时 `openspec/` 胜出。

#### 2. `openspec/rejected/` 准入三问（反膨胀硬纪律）
新增一条 `R-NNN` 必须**同时满足**以下三项，否则留在 `design.md` 随变更自然归档、绝不升格：
1. **可重犯性（Trap Test）**：半年后没读过原对话的新人/新 Agent 是否很可能再次提出或误踩这条路线？
2. **非正向复述（Anti-Duplication Test）**：扣除 `specs/` / `CHARTER.md` 正向规范后，增量核心必须是“**为什么拒绝 B / 为什么绝对不能碰 X**”；整条在描述“支持 A”的一律拒绝。
3. **具体败因（Concrete Failure Test）**：必须命名走拒绝路线导致的可验证破坏（宿主耦合、升级断裂、第二事实源、权限越界、静默丢数、预算爆表等），禁止空泛态度词。

#### 3. 编号、结构与体积纪律
- **全局唯一单调 ID：`R-001`, `R-002`, ...**（锚点 `<a id="r-001"></a>`），顺手消除旧 `D-*` 与推演产物 `assessment/DECISIONS.md` `D-*` 的术语碰撞，与 `T-NNN` / `BUG-NNN` 统一。由旧 `D-*` 提炼而来的条目可标注 `Legacy: D<n>`。
- 每域文件含 `## Scope`、`## Active`、`## Superseded`（1 行墓碑表）；每条 Active `R-NNN` 强制六元元数据（非空非占位）：
  `Seam` / `Rejected（拒绝的路线/做法）` / `Why（败因与真实代价）` / `Instead（现行正路）` / `Reopen when（重开/退役条件，可链 T-NNN，永久不变量写 never: ...）` / `Origin`（归档 change 或权威文档，禁止逆向依赖 `_backlog/`）。
- **单卷体积硬上限 ≤ 35 KB**（留足单次 `read_file` 46 KB 余量），废除“15 KB 全表压缩棘轮”；逼近 30 KB 时先审准入三问清退噪音，绝不靠削短旧条关键字腾空间。

#### 4. 推翻 / 重开协议（永不静默违背、永不抹除历史）
- 严禁未声明直接采用 Active `R-NNN` 拒绝路线，严禁直接删除 `R-NNN` 条目。
- 合法重开路径：在 `_backlog` 说明触发证据（核对 `Reopen when` / `T-NNN`）→ 受保护面按 `class: protected` 取得人工 `Approval` → 在 `design.md` 显式声明 `Supersedes: R-NNN` 并论证旧败因已失效 → 归档同提交把 `R-NNN` 移入同域 `## Superseded` 1 行墓碑表（`R-NNN | 原拒绝路线 | superseded by <change-id> (<date>): <原因>`），ID 永久不复用。

#### 5. 历史 `D1..D153` 与旧账本退役契约
- **分流毕业，不全量重抄**：已落 `openspec/specs/` 的正向产品 `D-*` 与已落 `CHARTER.md`/`policies/`/`docs/engineering/` 的正向治理 `D-*` 正式毕业不双写；将 `D1..D153` 中含真实拒绝路线/禁区的条目、16 条 `Superseded/Void` 反例，以及 11 月 16 日至今 42 个未记 `D-*` 的非 bug 归档中的承重 `Alternatives`（如 `2026-12-04-concierge-intake-ui-and-lead-triage`、`2026-12-02-bounded-child-discovery` 等）精准提炼入 6 域 `openspec/rejected/<domain>.md`。
- **原子退役**：同变更移除 `decisions.md` (retired)、`decision-homes.md` (retired)、`ledger-routing.mjs` (retired)，在 `docs/reference/surface-redirects.md` 登记重定向，门禁禁止旧账本复活；刷新 42 个引用旧账本路径及 24 个直接引用 `D-*` 的活跃载体与 `STATUS.md` 20 条替代指针。
- **`protected` 审批无缝过渡（`x-schema-rev: 4`）**：已归档 v1/v2/v3 变更与 16 个旧 `Approval.decision_id: D<n>` 冻结不回溯（沿用 D51 先例）；新 `protected` 变更由人工 `Approval` 直接锚定在变更自身，并以 `rejected_impact: R-NNN... | none: <reason>` 替代 `decision_id`。

#### 6. `_backlog` 与 `openspec` 事前防错闭环
- 只读查询面：`probes/analyze/<rejected>.mjs`（`pnpm openspec:rejected --domain <d> [--seam <s>] [--cap <domain/cap>] [--json]`）一次联查该域 Active `R-*` 与相关 Active `T-*`。
- `_backlog`：issue/bug 模板增加查询提示；`tools/backlog/move.mjs` 推进到 `待落地`/`修就绪` 时如未见 `R-*` 或显式核对痕迹，打印非阻断提醒。
- `openspec:new`：按 `--domain` / `--conforms-to` / capability 自动输出该域 Active `R-*` 禁区摘要与相关 `T-*`。
- `design.md` + `openspec:check` / `openspec:archive`（`x-schema-rev: 4`）：新增 `Checked rejected:`、`Supersedes:`（可选）与 `Promote to openspec/rejected/:` 锚点；硬门禁拦截引用已 `Superseded` 的 `R-*`、拦截声明 `Supersedes` / `Promote: yes` 却未在归档前同步落位 `openspec/rejected/<domain>.md` 的变更。

## 验收标准

- **AC1（四格宪法与常驻载体全同步）**：`CHARTER.md`、`AGENTS.md`、`CONTEXT-MAP.md`、`docs/README.md`、`docs/glossary.md`、`openspec/AGENTS.md`、`openspec/config.yaml`、`openspec/policies/simple-reliable-control.md`、`openspec/schemas/bizsim/schema.yaml`、`openspec/CAPABILITIES.md`、`openspec/methods/{issues-to-openspec,bug-fix}.md`、`_backlog/AGENTS.md`、`_backlog/issues/README.md` 与 `openspec/rejected/<README>.md` 全部完成四格单权威、准入三问、推翻协议与 `R-NNN` 术语同步，且全仓活跃载体零残留“往 `decisions.md` (retired) 写行”的旧指引。
- **AC2（6 域 `openspec/rejected/` 首版达标与历史零遗漏）**：`openspec/rejected/{platform,agent,run,artifacts,cockpit,repo}.md` 全部建立，与 `openspec/CAPABILITIES.md` 5 域 + `repo` 1:1 严格对齐；历史 `D1..D153` 完成全量去向分流审计（正向毕业 vs 提炼入卷），且 16 条历史退役反例与近期未记 `D-*` 的承重归档 `Alternatives` 已提炼落位；每条 Active `R-NNN` 六元字段完整且每卷 ≤ 35 KB。
- **AC3（旧账本原子退役与零断链）**：`decisions.md` (retired)、`decision-homes.md` (retired)、`ledger-routing.mjs` (retired) 已退役并在 `docs/reference/surface-redirects.md` 登记重定向；`openspec/changes/archive/STATUS.md` 20 条替代指针与 `tools/openspec/archive-index.mjs`（重跑 `pnpm openspec:index`）已切至新体系；`checks/gates/docs-links.mjs`、`checks/terms.mjs` 与契约测试全绿且门禁能拦住旧账本复活。
- **AC4（新门禁 `checks/gates/<rejected>.mjs` 真红→真绿）**：`tests/checks/gates/<rejected>.test.mjs` 具备完整负向用例，证明缺域/多域、重复或断号 `R-NNN`、缺必填字段或占位符、单卷超 35 KB、非法 `## Superseded` 格式、以及旧 `decisions.md` (retired) 复活全部真红，修复后真绿；且 `openspec validate --all --strict` 确认与 `@fission-ai/openspec` CLI 零冲突。
- **AC5（`protected` 审批无缝过渡与历史兼容）**：`x-schema-rev: 4` 的 `protected` 变更通过 `Approval` + `rejected_impact` 校验，历史 v1/v2/v3 归档（含 16 个 `Approval.decision_id: D<n>`）保持冻结兼容、`pnpm openspec:audit` 与 `pnpm openspec:check` 全绿。
- **AC6（只读查询与 `openspec:new` 事前亮红线）**：`pnpm openspec:rejected --domain <d>`（及 `--seam` / `--cap` / `--json`）稳定输出对应域 Active `R-NNN` 与相关 `T-NNN`；`tools/openspec/new-change.mjs` 在按 `--domain` 或 `--conforms-to` 创建变更时自动打印对应域禁区摘要，且登记在 `docs/engineering/surfaces.md` 与 `probes/README.md`。
- **AC7（`_backlog` 与 `openspec` 设计对账和升格硬闭环）**：`tools/backlog/templates/{issue,bug}.md` 与 `tools/backlog/move.mjs` 提供非阻断核对提示；`design.md` 模板含 `Checked rejected:` 与 `Promote to openspec/rejected/:`；`checks/gates/openspec.mjs` 与 `tools/openspec/archive-change.mjs` 对 `x-schema-rev: 4` 变更红灯拦截引用已 `Superseded` 的 `R-*`、以及声明 `Supersedes` / `Promote: yes` 却未在 `openspec/rejected/<domain>.md` 落位的变更，均有对应单测证明真红→真绿。
- **AC8（全仓验证门禁通过）**：两个变更各自归档前均实跑并全绿通过 `pnpm verify --strict-warnings`、`pnpm test`、`pnpm openspec:check`、`pnpm openspec:audit` 与 `openspec validate --all --strict`（含 `suite-census.json` 对齐）。

## Change map

- change_count: 2
- changes: openspec-rejected-constitution-and-migration, openspec-rejected-workflow-guardrails
- why_this_many: 2 个具有明确前后依赖、独立可落地且审批等级不同的治理变更边界：Change 1（`class: protected`，需 `review: user`）原子建立 `openspec/rejected/` 宪法/6 域首版/新门禁并同步退役 `decisions.md` (retired)（避免双源并存窗口）；Change 2（`class: contract`，`skip_specs: true`，触及 `checks/gates/` 需独立 review）在已落地的稳定语料上叠加只读查询面、`_backlog` 提醒、`openspec:new` 事前注入与 `x-schema-rev: 4` 升格/推翻闭环校验。
- not_split_because: 不把 Change 1 再拆成“新建 `openspec/rejected/`”和“退役 `decisions.md`”，因为两步拆开会人为制造一段双源并存和门禁分裂的脏窗口；不把 Change 2 再按 `_backlog` / `openspec:new` / `openspec:check` 拆成多变更，因为它们共享同一套 `x-schema-rev: 4` 对账契约与单解析器。
- landing_order: 1/2 `openspec-rejected-constitution-and-migration`（`class: protected`）→ 2/2 `openspec-rejected-workflow-guardrails`（`class: contract`）

## 落地关联

- change: `openspec-rejected-constitution-and-migration` (archived 2026-12-04)
- change: `openspec-rejected-workflow-guardrails` (archived 2026-12-04)
