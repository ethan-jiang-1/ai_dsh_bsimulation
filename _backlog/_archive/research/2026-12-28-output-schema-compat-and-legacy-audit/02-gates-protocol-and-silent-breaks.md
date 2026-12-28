---
topic: 2026-12-28-output-schema-compat-and-legacy-audit
intent: 梳理 v0..v14 门禁契约矩阵、22 处未做版本门控的静默破坏规则、v15+ 前向兼容崩溃链与 12 个 bsim 生命周期动词的历史案隐患
---

# 门禁契约矩阵、静默破坏规则与生命周期隐患底账

> 说明：本文件源码路径除特别标注外，均相对于 `packages/bizsim-pack/`。当前常量（`src/lib/state.ts:56,59`）：`SUPPORTED_SCHEMA_MIN = 7`，`RUN_SCHEMA_VERSION = 14`。

---

## 1. `unversioned/0` 与 `v1..v14` 完整版本演进矩阵

| 版本 | `isSupportedSchemaVersion` | 精确契约增量与主要执行点 |
|---|---|---|
| **unversioned / `0`**（`state.json` 与 `RUN_RECORD.md` 均无） | `true`（`state.ts:200-203`） | `GATE_MIN_SCHEMA`（`src/lib/gates/phase-gates.ts:17-25`）跳过 `record(1)`/`sources(2)`/`frame(3)`/`authorize(3)`/`review(3)`/`plan(7)`/`brief(9)`；但 `checkFrame` 仍强制 H0 `frame_run confirm`（`gates/frame.ts:96-101`）。`structure` 走 `LEGACY_REQUIRED` 19 文件（`gates/structure.ts:17-37,305`）；`assessment` 2 列 D-ID；`final` 12 节 `One-minute summary`；`what-if` 走 `checkDerivedLegacy`；`basisDigest` 走 v1 位置规则 `cells[5]`；`rerun` 拒（`<4`）。 |
| **`v1`** | `false` | 新增 `run_schema_version`、`created_with`（`state.ts:486-493`）与写一次 `RUN_RECORD.md`（`record` 门禁）；`structure.ts:224` 启用 `versionedRun = true`。 |
| **`v2`** | `false` | 新增 `sources` 门禁（`sources.json` `schema: 1`、`SRC-1` BP sha256 绑定、`## Sources`/`## Coverage`）；宿主机 web egress 启用 v2+ 来源账本与仅限 fetch（`hitl/egress.ts:1352-1389`）。 |
| **`v3`** | `false` | 新增 `frame`、`authorize`、`review` 门禁与 `frame/GOAL.md`（`basis.ts:243` `frame_ref`、`decisions.ts:235` `reviewRouteProblem`）。 |
| **`v4`** | `false` | 新增证据时效头（`ASSESSMENT.md`、PEV-A/C `PLAN`/`VALIDATE` 绑 `source_iteration`/`source_basis_digest`/`plan_digest`）；启用 `bsim rerun`（`commands/rerun.ts:28`）。 |
| **`v5`** | `false` | 新增 D-ID 结算（`assessment.ts:217` 9 必选列、`DEC-*`/`human:<name>` 复核）与 `FINAL.md` `outcome_kind` + 5 列 `Evidence map` + `referenceErrors`（`final.ts:310`）。 |
| **`v6`** | `false` | 启用确定性闭式算式库（`methods/what-if.ts:677` `checkDerivedV6` + `scenarios/model.json`）。 |
| **`v7`**（`SUPPORTED_SCHEMA_MIN`） | **`true`** | 新增 `plan` 门禁（`decision_review` 候选 `PLAN.md`、`plan_level: sketch|draft|candidate`）与 PEV-C `VALIDATE.md` 必提 `PLAN.md`（`pev.ts:460,536-538`）；仍沿用 `LEGACY_REQUIRED` 19 文件与 12 节 `FINAL.md`。 |
| **`v8`** | **`true`** | 启用按阶段创建与校验 `V8_BASE`（`structure.ts:305,267-293`、`reference/PHASES.md`、`README.md`、`pev/a`）；`gates/frame.ts:123` 禁止 `(H0 pending)`。 |
| **`v9`** | **`true`** | 新增 `assessment/DECISION.json`（`decision-brief/1`）与 `brief` 门禁；`FINAL.md` 切至 `V9_FINAL_SECTIONS`（`## Decision brief` 替换 `## One-minute summary`）；启用 derived readiness、`brief --write`、`--sync-facts`、Clean Export。 |
| **`v10`** | **`true`** | 强制 `state.agent_pack`（`state.ts:411-420`，报错文案仍硬编码 `"for run_schema_version 10"`）与 `RUN_RECORD.md` `agent_pack_*` 行；新增 `closed_unpublished` 状态。 |
| **`v11`** | **`true`** | 新增 `frame/GOAL.md ## Run posture`（`gates/frame.ts:117-121`）与 `CURRENT.md - language:`（`structure.ts:197`）。 |
| **`v12`** | **`true`** | 强制 `state.simulation: { method, method_version }`（`state.ts:396-401`），引入 `multi-period-cashflow`（`scenarios/timeseries.json`, `bizsim-timeseries/1`）与 `CURRENT.md - simulation:`。 |
| **`v13`** | **`true`** | ① `gates/basis.ts` 强制 `value/unit/time_scope` 列、5 态 `use_mode` 准入与 MD↔JSON 一致；② `what-if` 要求 `derived[].conditional_refs` 与非空 `scenarios[]` 匹配 `## Scenario Matrix`；③ `cashflow` 要求 `payback_kind` 与 `conditional_refs`；④ `brief-crosscheck.ts:39,551` 启用四向交叉校验。 |
| **`v14`**（`RUN_SCHEMA_VERSION`） | **`true`** | ① `panel.ts` 盲评反锚定 + `basis_refs` 存在性校验；② `pev.ts` hook 证据最小长度/反水话/锚点校验；③ `sources.ts` `evidence: bp_only` 禁 `kind: "url"`；④ `ledger.ts` `--owner human` 需 `ask_receipt`/`user_turn` 凭证；⑤ `trace.ts` `checkV14TraceIntegrity` + `publish.ts` 要求 `session_verified` PEV。 |

---

## 2. 4 种互相冲突的版本读取器与 16 道门禁门控全景

### 2.1 四种读取方式不一致

| 读取器 / 写法 | 定义位置 | 回退 `RUN_RECORD.md`？ | 绕过 `validateState`？ | 隐患 |
|---|---|---|---|---|
| `effectiveStateSchemaVersion(runDir, state)` | `src/lib/state.ts:193-197` | **是** | 否 | 未 `try/catch` 包裹 `RUN_RECORD.md` 语法解析（见 `01-empirical-cases-and-ui-autopsy.md` §6） |
| `stateSchemaVersion(state)` | `src/lib/compat.ts:10-13` | **否** | 否 | `state.json` 丢版本号时**静默降级为 `0`** |
| `runSchemaVersion(runDir)` | `src/lib/gates/read-state.ts:56-65` | **是** | **是**（裸 `readJsonObject`） | 放行 `<= 0` 非法整数（如 `0`、`-1`）→ `gateApplies` 误报 `LEGACY (ok: true)` |
| 裸 `state.run_schema_version` | 直接属性读取 | **否** | 否 | 传给 `phaseGates(runType, target, version = RUN_SCHEMA_VERSION)`（`phase-gates.ts:60`）时，**`undefined` 被 JS 默认参数静默提升为 `14`！** |

### 2.2 16 道门禁内部版本检查陷阱摘要

- **`structure`**（`gates/structure.ts:111,136,180,187,224,281,305,327`）：混用 `stateSchemaVersion` 与裸 `state.run_schema_version`；L111/L136 把 `undefined` 传给 `phaseGates` 导致无版本老案被当成 `v14`；`readState` 失败时（L303）回落成 `v8 = false`（跑 19 文件列表）。
- **`pack`**（`gates/agent-pack.ts:15,19-20`）：用 `effectiveStateSchemaVersion`，但在 `isSupportedSchema` **之前**先跑了 `readState`（见 §4）。
- **`record`**（`gates/record.ts:33,36`）：正确检测 `state.json` 丢版本而 `RUN_RECORD.md` 仍声明的情况。
- **`frame`**（`gates/frame.ts:87-88,117,123`）：直接调用时对 `v1..v2` 不返回 `legacy`（依赖外层 `GATE_MIN_SCHEMA`）。
- **`basis`**（`gates/basis.ts:41-49`）：用 `stateSchemaVersion`（无 `RUN_RECORD.md` 回退），丢版本号时 `requireFrame` 和 `v13` 会静默关闭。
- **`sources`**（`gates/sources.ts:400,416`）：`checkIngestManifestCoverage`（L311-340）无版本门控。
- **`brief`**（`gates/brief.ts:125,144-146`）：外层用 `effectiveStateSchemaVersion`，内部调 `adoptionGuardsRejection`（`brief-core.ts:104`）却用 `stateSchemaVersion`。
- **`scenario`**（`methods/what-if.ts:676`、`methods/multi-period-cashflow.ts:493`）：两者都用 `stateSchemaVersion`；`what-if.ts:392` 漏掉 `v13` 门控。
- **`panel`**（`gates/panel.ts:391-397`）：**严重缺陷**——`catch { runId = null }` 静默吞掉 `readState` 异常，把 `v14` 静默降为 `false`、`runId` 降为 `null`，可能放行 `PASS`！
- **`pev`**（`gates/pev.ts:255-344,458-461`）：validator 子会话与篡改检测对 `v0..v14` 无版本区分。
- **`plan`**（`gates/plan.ts`）：内部零版本检查（全靠 `GATE_MIN_SCHEMA.plan = 7`）。
- **`final`**（`gates/final.ts:268-274`）：`readState` 失败时退为 `version = 0`；内部 `adoptionGuardsRejection` 用 `stateSchemaVersion`。
- **`trace`**（`gates/trace.ts:29-48,266-343`）：仅 `checkV14TraceIntegrity` 门控 `>= 14`，其余 `v4` / `workspace-root/change` / 6 工具 / `subagent/catalog` 全部无版本区分。
- **门禁外同名漏洞**：`src/lib/navigation.ts:180-203`（`nextGate`/`reviewedGate`）与 `src/cockpit/projection.ts:888` 同样把 `state.run_schema_version`（`undefined`）传进 `phaseGates` 默升 `v14`；`brief-render.ts:330`、`lib/pack.ts:313,380`、`commands/rerun.ts:28`、`hitl/egress.ts:1352` 均未走 `effectiveStateSchemaVersion`。

---

## 3. 全部 22 项未做版本门控（或门控不全）的静默破坏规则与死锁

### 3.1 已坐实的 5 次历史 git 收紧铁证

1. **`commit 039f87fa`（2026-12-13）— `crux[].formula_ref` 语义突变**（`src/lib/brief-core.ts:285-299`）：从“非空字符串”收紧为必须命中 `isRegisteredFormulaId(...)`，未升 `decision-brief/2` 也未按 `run_schema_version >= 12` 分流 → 4/6 个 `v11` 案件直接变 `not_ready` 并锁死结论。后续 `b5975d68`、`27953d8b` 继续在同一处加严 `refs` 与重复 `id` 校验。
2. **`commit b5975d68`（2026-12-23）— `basis_digest_version: 2` 原地篡改哈希算法**（`src/lib/digest.ts:44`；`27953d8b` 另改反引号 `id` 剥离）：将 `canonicalLedger` 从 `JSON.stringify` 改成键排序的 `stableStringify`，**未升 `basis_digest_version: 3`** → 全部 6/6 个 `v11` 案件 `basis_digest` 集体失配（`structure` + `authorize` 全红）。
3. **`commit cd378f21`（2026-12-20）— `adoptionGuardsRejection` 无条件植入 `checkBrief`**（`src/lib/gates/brief.ts:144-145`、`brief-render.ts:346-347`、`gates/final.ts:273-276`）：不论是否到达 H2 或选择了 `revise`/`reject`，只要 `conditional_go` 含未满足 `critical` 条件即判红。
4. **`commit 57e541f9`（2026-12-22）— `COVERAGE_ROUTES` 严格日期正则**（`src/lib/gates/sources.ts:49`）：`revisit:` 收紧为 `revisit:\s*\d{4}-\d{2}-\d{2}`，未按版本分流 → 3/6 个 `v11` 案件的 `revisit:T+7` 失效。
5. **`commit 030aa2f9` / `385e0f77` 等 — `renderBriefText` 格式化变更无版本隔离**（`gates/brief.ts:56-58,84`、`gates/final.ts:302-305`）：两道门禁都要求 `ASSESSMENT.md` / `FINAL.md` 的 brief 区域与**当前最新** `renderBriefText()` **逐字节相等**（即便 `brief_digest` 吻合！），任何转义/措辞微调（如 `cell()`、`renderGaps` 冒号转义、`renderCrux` 回退文案）都会追溯打红全部历史 `v9..v13` 案件。

### 3.2 重大发现：`v13`/`v14` 数学死锁

- `syncBriefFacts`（`src/lib/brief-crosscheck.ts:678`）按 `v13+` 规范把延期的 `CRITICAL` PEV 发现以 `status: 'open'` 自动写入 `instrument.validation.conditions[]`；
- `crossCheckValidation`（`src/lib/brief-crosscheck.ts:541`）明确**禁止**把延期发现标记为 `'satisfied'`；
- `adoptionGuardsRejection`（`src/lib/brief-core.ts:53-126`）在 `checkBrief`（`gates/brief.ts:144-145`）和 `writeBrief`（`brief-render.ts:346-347`）中**无条件拒绝**任何含非 `'satisfied'` `critical` 条件的 `conditional_go` brief。
- **后果**：只要一个 `v13`/`v14` 案件推荐 `conditional_go` 且带有延期 CRITICAL PEV 发现，它就**既无法 `brief --write`，也无法通过 `checkBrief` 进入 `reviewed`**——形成死锁。

### 3.3 其余全部 16 项潜伏静默破坏规则

6. **`validateBriefShape` 全量零版本门控**（`brief-core.ts:242-555`）：`checkScalarLines`（禁换行与 HTML 注释）、`validateProvenance`（`BUG-739` 禁 `source_basis_digest: null` 与 `source_iteration` 强制匹配）、`validatePlaceholders`（禁 `pending:`/`n/a`/等键名）、`change[]`/`gaps[]` 的 `v13` 字段格式校验均对 `v9..v12` 生效。
7. **`checkConfirmedDecisions` 无版本门控**（`gates/brief.ts:95-115`）：要求 `provenance.decisions_recorded` 包含账本中**每一条** `confirmed` 决策（导致 H2 后未重跑 `brief --write` 的历史案报错）。
8. **`candidateDispositionProblem` 无版本门控**（`decisions.ts:195-204`，被 `gates/brief.ts:146` 与 `gates/final.ts:355` 调用）。
9. **5 态 Basis 准入 `eligibleBasisForCalc` 无 `v13` 门控**（`src/lib/calc.ts:71-118`；`methods/what-if.ts:88,154-157,560,577-580`；`methods/multi-period-cashflow.ts:174-201,227`）：尽管 `gates/basis.ts:127-135` 是 `v13` 门控，`calc`/Studio 却在 `v6..v12` 无条件拒绝 `stale`/`excluded`/`missing`/`conflicting`/`blocked`。
10. **闭集单位表与货币锁定无 `v13` 门控**（`src/shared/what-if.ts:294-445`；`src/lib/calc.ts:46-50,165`）：`v6..v12` 使用 `¥`、非 EUR/CNY、多斜杠 `EUR/user/month`、`CNY/store`、`EURk`、`CNY/万` 全被拒绝。
11. **`checkWhatIfScenariosSection` 半截门控**（`methods/what-if.ts:359` vs `362-429`）：只对 `list.length === 0` 判 `v13`；**L392 检查 `stored.conditional_refs` 漏掉了 `if (v13)`**，与 L183 矛盾。
12. **`multi-period-cashflow` 强要求 `v12` `unit` 非空**（`shared/methods/multi-period-cashflow.ts:274-289`、`lib/methods/multi-period-cashflow.ts:195-202`）：而 `v12` 并未强制 `BASIS.md` 带 `unit` 列。
13. **`checkScenarioMatrix` `no_alternative_reason` 无版本门控**（`methods/studio-helpers.ts:132-144`）：打红 `v7..v12` 仅含 `base` 行的 `quick_review`。
14. **`checkDriverTree` 未知 `B-*` 校验无版本门控**（`methods/what-if.ts:477-479`）。
15. **`checkIngestManifestCoverage` 无版本门控**（`gates/sources.ts:311-340,422`）：任何带 `input/materials/manifest.json` 的旧 `--inbox` 案件均可能被回溯判红。
16. **`bp_only` 门禁/运行时不对称**（`gates/sources.ts:400` 限 `v14+`，而 `commands/research.ts:24-31` 与 `hitl/egress.ts:1356-1367` 拦 `v11..v13`）。
17. **`structure.ts` `CURRENT.md` 严格校验缺豁免**（`gates/structure.ts:164-218`）：`## Question`（应从 `v8` 起）、`- Gate:` 精确文本（含 `closed` 案）、`- status:` 后缀全对 `v1..v14` 强制执行；`- language:`（L197）在 `schemaVer < 11` 但 `state.language` 已存在时不豁免（如 `v7-case`）。
18. **`final.ts` `extractEvidenceFiles`（`BUG-918`，L124-142）误杀普通斜杠文本**（`company.com/deck.pdf`、`A/B.test`、`org/repo.git`）且无版本门控。
19. **ID 正则缺少尾边界 `(?![A-Za-z0-9_])`**（`final.ts:149,152,155,198,319,333`、`assessment.ts:154,169`、`sources.ts:68`）：正文出现 `B-2B`、`D-30d`、`D-1a` 会误报引用了未知 `B-2`/`D-30`/`D-1`。
20. **`isPlaceholderBlock` 拒绝纯表格章节**（`document.ts:391-400`，影响 `final.ts:343`、`assessment.ts:189,191`、`frame.ts:111`、`plan.ts:153`）：仅含 Markdown 表的历史章节被判 `"empty or a placeholder"`。
21. **`panel.ts` 一致性/强反对正则、`plan.ts` `sketch` 禁令、`pev.ts` & `trace.ts` `subagent/catalog` 校验全部无版本门控**（`panel.ts:122-300`、`plan.ts:49-71,127-139`、`pev.ts:255-344,525-530`、`trace.ts:29-48,266-340`）：只要设置 `DSH_HOME`，缺少新式 `subagent/catalog` 的老案件 `checkPev`/`checkTrace` 必红；全局 `G1–G21`（`document.ts:413-595`）也对全部历史案无差别生效。
22. **`validateState` 过严拒绝 `null` 合法值**（`src/lib/state.ts:400,417`）：拒绝 `"simulation": null`（与 `shared/methods/registry.ts:144` 冲突）以及 `agent_pack.behaviorDigest: null` / `assetsDigest: null`（与 `RecordedPackIdentity` 和 `ExportManifest` 冲突）。

---

## 4. 未来版本（`v15+`）与子产物升版崩溃链

### 4.1 `readState()` 抢跑导致 `isSupportedSchemaVersion` 彻底失效

`readState(runDir)`（`src/lib/state.ts:352-389`）在返回前无条件调用 `validateState(state)`（`state.ts:456-536`）：
- `validateState` 检查 13 个必填字段、`phase`、`run_type`、`status`、`language`、`simulation.method`、`simulation.method_version`（限 `1..1`）、`basis_digest_version`（限 `1|2`），却**没有 `run_schema_version <= RUN_SCHEMA_VERSION` 上限检查**！
- **结果 1（`v15` 带任何新枚举/新方法/`basis_digest_version: 3`）**：`validateState` 抢先抛错，**永远到不了 `isSupportedSchemaVersion(15)`**。`checkAgentPack` 误报 `state: invalid phase: ...`；`acceptPackForRun` 漏出裸异常（非 `unsupported-schema`）；`migrate-case` 漏出裸异常；`basisDigest` 抛无 `code` 裸 `Error`；**`checkPanel`（`gates/panel.ts:391-397`）吞掉异常后可返回 `PASS`**；Cockpit 误显示 `state.json 无法读取`。
- **结果 2（`v15` 枚举恰好仍兼容 v14）**：`readState` 放行；CLI `bsim check` 被 `assertAgentPack` 拦下，**但编程入口 `runGate`/`runGates`（`src/lib/check.ts:154-215`）从不检查 `isSupportedSchemaVersion`**，其余 15 道门禁直接用 v14 规则执行甚至返回 `PASS`；**`bsim status` 在检查前已重写 `CURRENT.md`**；`export`/`import`/`adopt`/`diff`/`pack`/只读 `calc` 全部放行。

### 4.2 子产物升版（`v2`）的失控行为

| 子产物升版 | 实际行为 |
|---|---|
| `DECISION.json` (`decision-brief/2`) | `checkBrief` 报错但仍继续跑 `adoptionGuardsRejection` 与 `crossCheckBrief`；**`checkFinal`（`final.ts:294-308`）调 `readBrief` 不抛错不判 schema，可能放行 `PASS`！**；**`syncBriefFacts`（`brief-crosscheck.ts:706-751`）完全不校验 `brief.schema`，直接按 v1 结构覆写 `decision-brief/2` 文件！** |
| `input/materials/manifest.json` (`schema: 2`) | `validateIngestManifestShape`（`shared/ingest-contract.ts:302-338`）**从不检查 `manifest.schema`**，静默放行。 |
| `research/plan.json` / `results.json` (`schema: 2`) | `readPlan`（`research.ts:116`）与 `readResults`（`research.ts:264`）只检查 `typeof schema === 'number'`，缺失则默填 `1`；`egress.ts` 不查 `plan.schema`。 |
| `logs/present.jsonl` / `logs/asks.jsonl` (`schema: 2`) | 静默跳过（`present-receipt.ts:249`、`ask-receipt.ts:218`），当作缺失处理。 |
| `sources.json` (`schema: 2`) | `gates/sources.ts:132` 与 `basis-render.ts:379` 拒；但 `digest.ts:44` 与 `egress.ts:1224` 放行。 |
| `BP.source.json` (`schema: 2`) / `timeseries.json` (`bizsim-timeseries/2`) | Fail-closed 拒绝（`structure.ts:238`、`shared/methods/multi-period-cashflow.ts:477`）。 |

---

## 5. 12 个 `bsim` 生命周期动词在历史案件上的缺陷矩阵

| 动词 | 关键位置 | 守卫状态与历史/终态案件缺陷 |
|---|---|---|
| **`accept-pack`** | `src/lib/pack-accept.ts:100-154` | ① **无 `closed`/`superseded`/`blocked` 守卫**，可篡改已发布闭案；② **`v7..v9` unpinned 无限循环**（`pack-id.ts:247` 先于 `pack_accept` 返回 `unpinned`）；③ **漏写 `pack_accept.name`**（与 `pack-id.ts:235` 检查不齐）。 |
| **`migrate-case`** | `commands/migrate.ts:50-160`、`case-ops.ts:648-684` | **实锤制造跨代缝合怪（Frankenstein Hybrid）**：保留原 `run_schema_version`（如 `11`/`7`），却用 **v14** 覆盖 `AGENTS.md`、`NODES.md`、`method-library.md`、`question-patterns.md`、`reference/*.md`、`RUN.md`、`RUN_RECORD.md`、`CURRENT.md`、`bin/bsim*`，并让 `manualDrift()` 归零彻底掩盖错配！且无 `closed`/`superseded` 守卫、清空 `session_id` 后旧 `present.jsonl`/`asks.jsonl` 仍指向旧会话。 |
| **`status`** | `commands/lifecycle.ts:154-180` | **违背 `R-028` 与 `run/legacy`**：在 `checkAgentPack` / `isSupportedSchema` **之前**就持锁重写 `CURRENT.md`，直接污染漂移未确认案、已闭案、`v7`/`v8` 旧案与 `v6`/`v15` 不支持案。 |
| **`rerun`** | `commands/rerun.ts:15-98`、`src/lib/write.ts:320-450` | **跨代模板缝合**：轮转 `ARCHIVE_DIRS` 后从**当前 v14 `templateDir()`** 回填模板（给 `v7..v8` 灌入含 `## Decision brief` 的 `FINAL.template.md`，而 `checkFinal` 对 `<v9` 要求 `## One-minute summary`）；并在 pre-v14 案上写出 `logs/asks.invalidated.json`。 |
| **`brief --write`** | `commands/brief.ts:28-49`、`brief-render.ts:315-402` | **无 `closed`/`accepted_working_view`/`superseded`/`blocked` 守卫**，可篡改已发布终态交付物；对 `v9..v13` 强制执行无版本 `validateBrief` + `adoptionGuardsRejection` + 最新 `renderBriefText`。 |
| **`brief --sync-facts`** | `brief-crosscheck.ts:706-751` | 拒 `closed`/`superseded` 但**漏拒 `blocked`**；不校验 `brief.schema`（覆写 `decision-brief/2`）；往 `v9..v12` 注入 `v13` 字段且不同步重渲染 `ASSESSMENT.md`/`FINAL.md`。 |
| **`calc`** | `methods/run-calc.ts:25-44`、`commands/calc.ts:13-95` | 正确拒绝终态与阻塞态；但套用无版本 5 态准入和严格单位表；`--project` 分两次加锁**非原子**（MD 投影失败时 JSON 已写盘）；往 `v7..v12` 写入 `conditional_refs`。 |
| **`import`** | `src/lib/case-export.ts:173-255` | 未校验 `isSupportedSchema`/`assertAgentPack`；**丢 `+x` 权限缺陷（L242）**：仅当 `bin/bsim` 字节全等于当前 `RUN_CLI_SCRIPT` 才设 `0o755`，历史旧版 `bin/bsim` 导入后变 `0o644` 报 `Permission denied`。 |
| **`adopt`** | `commands/adopt.ts:15-92`、`case-adopt.ts:24-43` | 仅检查 `state.json` 存在，零 `readState`/schema 校验，原样拷贝（不制造缝合怪，但也保留失效 `bin/bsim*`）。 |
| **`export`** | `src/lib/case-export.ts:136-170` | 仅读 `readState`，无 pack/schema 拦截；对 `v7..v13`、`closed`、`superseded` 友好。 |
| **`diff`** | `src/lib/iteration-diff.ts:227-263` | 只读无锁；缺旧版 `history/iter-<n>/basis/basis.json` 时优雅降级为 `basis.available = false`。 |
| **`publish` / `check`** | `commands/lifecycle.ts:313-341`、`publish.ts:310-379` | `publish` 正确豁免 `v7..v13` 的 `session_verified` PEV，但失败（含重复发布或包漂移）必向 `logs/checks.md` 追加 `FAIL`；`bsim check` 按 `R-026` 对已闭案同样追加 `FAIL` 尾行，直接诱发过程页 `已关闭 → 阻塞`（另注 `commands/lifecycle.ts:242-259` `bsim advance` 也在跑门禁**之前**重写 `CURRENT.md`）。 |
| **`bin/bsim.mjs` 兜底** | `scaffold/templates/run/bin/bsim.mjs:27-39,77,94-103` | `COMPAT_FALLBACK_VERBS`（`accept-pack`/`migrate-case`/`status`）只比对包 `version`，**并未按规范核验 `same-schema`**。 |
