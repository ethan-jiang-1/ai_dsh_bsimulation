---
topic: 2026-12-28-output-schema-compat-and-legacy-audit
intent: 整理 OpenSpec 规范违约对账、受保护表面与 R-NNN/T-NNN 约束、目标四层 Schema 与兼容架构、4 波落地蓝图及 Owner 已定型拍板
---

# 目标 Schema 架构、治理约束与分波落地蓝图

## 1. OpenSpec 规范承诺 vs 现行代码违约对账

### 1.1 运行态直接违约

| 规范来源 | 规范承诺 | 现行代码违约位置 |
|---|---|---|
| `openspec/specs/run/gates/spec.md:107` & `cockpit/projection/spec.md:235-252` | `pack_compat` 可操作；`accept-pack` 解决漂移 | `src/lib/pack-id.ts:247-255` 在检查 `pack_accept` 前返回 `'unpinned'`，导致 `v7..v9` 无限空转循环；`pack-accept.ts:125-135` 漏写 `name` |
| `openspec/specs/run/legacy/spec.md:11,38` & `run/lifecycle/spec.md:49,55-57` & `R-028` | `v7`/`v8`/unversioned 与漂移案不原地重写 | `scripts/bsim/commands/lifecycle.ts:154-180` `bsim status` 在检查 pack 与 schema 范围**之前**重写 `CURRENT.md`（`advance` L242-259 同样先写后检） |
| `openspec/specs/run/legacy/spec.md:11` | 无版本号旧案仅跑 `min_schema <= 0` 的门禁 | `phase-gates.ts:33-37,60` 默参 `RUN_SCHEMA_VERSION = 14`，`navigation.ts:181-202`、`structure.ts:111,136`、`projection.ts:888` 传入 `undefined` 变成跑全套 v14 门禁 |
| `openspec/specs/cockpit/projection/spec.md:180-185` | 损坏设置文件返回非 `5xx` 的 `settings-unreadable` | `src/cockpit/routes.ts:921-927` `POST /bizsim/run-settings` 返回 **`500`**（`GET` 在 L863 返回 `400`） |
| `openspec/specs/artifacts/decision-brief/spec.md:50,107` | 缺省 `ask.recommended` 渲染为 `(not stated)` / `not stated` | `brief-core.ts:623` 保留 `""`，`value.ts:104` 原样返回 `""`，`brief-render.ts:220` 输出空白 `Recommended: ` |
| `openspec/specs/artifacts/expert-panel/spec.md:23` | `panel` verdict 使用 `must_answer_questions` | `src/cockpit/studio.ts:493` 只读 `must_answer`，静默丢弃 `must_answer_questions` |
| `openspec/specs/run/lifecycle/spec.md:20` & `run/gates/spec.md:117` | schema 版本权威为 `state.json` 与 `RUN_RECORD.md` 对账 | `brief-render.ts:328`、`gates/basis.ts:48`、`methods/what-if.ts:676`、`multi-period-cashflow.ts:493`、`lib/pack.ts:313,380`、`rerun.ts:28` 未用 `effectiveStateSchemaVersion` |
| `openspec/specs/run/lifecycle/spec.md:49` | `bin/bsim.mjs` 仅在同 schema 包版本不同时放行兜底 | `scaffold/templates/run/bin/bsim.mjs:27-39,77,94-103` 只比对包 `version`，从不查 `run_schema_version` |
| `openspec/specs/run/legacy/spec.md:11` vs `cockpit/projection/spec.md:20` | **规范间自相矛盾**：前者允许无版本号案省略 `RUN_RECORD.md`，后者 `isRunDir` 强制要求 `RUN_RECORD.md` | `src/lib/read.ts:346-355` 拒掉所有无 `RUN_RECORD.md` 的合法 unversioned 案件 |
| `openspec/specs/artifacts/decision-brief/spec.md:60-64` | 旧别名仅限 `v7..v12` | `brief-core.ts:366-378,438-446,623-786` 未判 `<= 12`，`v13`/`v14` 照单全收 |
| `openspec/specs/run/gates/spec.md:11` vs `:20` & `cockpit/decision-ui/spec.md:54` | `adoptionGuards` 仅在 `H2 adopt` 拦 `conditional_go` 还是无条件拦 | `brief-core.ts:95-120` 无条件拦，导致 pre-H2 `brief --write`、`checkBrief` 失败并与 `v13` 延期 CRITICAL 发现形成数学死锁 |
| `openspec/specs/artifacts/basis/spec.md:45` | `bp_only` 禁 `kind: url` 限 `v14+` | `gates/sources.ts:403` 限 `v14+`，但 `hitl/egress.ts:1352-1368` 与 `commands/research.ts:24-31` 对 `v11..v13` 亦阻断 |

### 1.2 过时规范与文档文本（须同步校准）

- `openspec/specs/run/protocol/spec.md:155`：仍写 `mode`/`depth`/`evidence_bar`（代码 `src/lib/posture.ts:10-23` 实为 `family`/`evidence`/`output`/`conventions`）。
- `openspec/rejected/run.md:97`（`R-028`）：仍写 `v7..v11`（实为 `v7..v14`）。
- `packages/bizsim-pack/src/lib/state.ts:412`：报错文案硬编码 `"for run_schema_version 10"`（实用于 `>= 10`）。
- `openspec/specs/artifacts/candidate-plan/spec.md:11`：漏列 `sketch`；`expert-panel/spec.md:23`：未写 `confidence` 的 `[1, 5]` 边界；`run/gates/spec.md:121`：场景漏列 `v9` 与 `v14`。
- `packages/bizsim-pack/specimens/cafe-payback/state.json`：虽为 `v14`，却漏写 `basis_digest_version` 且填了 `active_decision: "D-001"`。
- `src/lib/digest.ts:95-103`：`basisDigest` 对 `basis/basis.json` 只哈希裸文本，不校验 JSON 对象合法性。

---

## 2. 必须严守的治理红线与约束

### 2.1 `class: protected` 表面（应用前必须人类 `Approval`）

涉及以下任一路径/契约的 OpenSpec 变更必须标记 `class: protected`（`openspec/config.yaml:44-48`、`openspec/CAPABILITIES.md:107-123`、`openspec/rejected/README.md:69-76`）：
- `state.json` 语义、状态机、单写者与终态守卫
- H0 / Basis / H1 / H2 / block 人类决策口径
- `deliverables/FINAL.md` 来源证明、brief 区域绑定与 `bsim publish`
- `basis_digest_version`、`RUN_SCHEMA_VERSION`、`SUPPORTED_SCHEMA_MIN`、`packIdentity` 元组
- `vendor/dsh/`（严格只读）、`CHARTER.md`、能力目录拆并、基线放宽、以及重开/替代跨受保护面的 `R-NNN`

`proposal.md ## Approval` 强校验（`checks/gates/openspec.ts:1509-1535`）：必须包含 `approver: human: <name>`（拒绝 agent/operator/pending）、`decision: approved`、`date: YYYY-MM-DD`、`conditions:`、`rejected_impact: R-NNN... | supersedes R-NNN | none: <reason>`。且 `seam: gate|protocol|state` 与 `checks/gates/` 收口须由 `user` 或独立 `subagent:<id>` 审查。

### 2.2 关键 `R-NNN` 与 `T-NNN` 边界

- **`R-019`**：严禁第二状态写者或把 `state.subagents` 升为权威。
- **`R-021`**：严禁将 DSH session log 拷入 `<run>/` 或导出包；严格 `v4` 适配，不可静默降级未知日志代际。
- **`R-024`**：严禁绕过 `document.ts`/`md.ts`（`G1–G16`, `G21`）与 `paths.ts`/`write.ts`/`case-ops.ts`（`G17–G20`）。
- **`R-026`**：`bsim check` 默认失败记账（`logs/checks.md`）；评估阶段不加锁，仅追加 FAIL 行时加锁。**（因此修 `已关闭 → 阻塞` 应修 `process.ts` 终态判定与 `PHASE_GATES.closed` 对齐，而非取消 `R-026` 记账！）**
- **`R-028`**：严禁把 `behaviorDigest` 当旧案不兼容单位、严禁静默原地自动迁移 `v7`/`v8`、严禁静默重开已闭案或自动删除历史案/日志。
- **`R-032` / `R-034`**：算式与 `BASIS.md` 分离、`DECISION.json` 为唯一简报真源。
- **`T-011` / `T-018` / `T-020` / `T-028` / `T-034`**：重开闭案、自动清理、profile 组成指纹、退场巡检、门禁字段可学性与模板补齐均按触发器治理。

### 2.3 `GATE_LIST` 已达 `32 / 32` 上限与合法挂接点

`checks/gates/index.ts:159-193` 已占满 **32/32**（`local-gates.test.ts:130-140` 与 `openspec/specs/run/gates/spec.md:195` 锁死上限，且 `gate-red-proofs.json` 要求 1:1 映射）。**严禁新增第 33 道门禁**，新防漂移检查必须挂入：
1. **`checks/gates/pack.ts`（`checkPackStatic`）**：已拥有 `specimens/`、`presets/*/skills/`、`package.json` 校验，可扩展校验产物 Schema 注册表与模板一致性。
2. **`checks/gates/openspec.ts`**：已拥有 `supportedSchemaMin`、死 schema 检查、`seamProofErrors`、`proofTitleErrors`、`checkResearchShape`。
3. **Vitest 契约套**：`tests/contracts/doc-contract.spec.ts`、`tests/contracts/spec-trace.spec.ts`、`tests/lib/gates/*.spec.ts`（纯进程内，零子进程；注意 `tests/contracts/` 新增文件须登记 `tests/contracts/README.md`，且 `run/gates` 证明只准引用公共 `runGate`/CLI 套件，禁用 `INTERNAL_HELPER_SUITES` 基名）。

另须遵守 OpenSpec 单变更预算：每变更 **`<= 2` capabilities、`<= 4` ADDED+MODIFIED、`<= 6` blocks**，同一时刻只开一个活跃变更。

---

## 3. 目标架构：四层正交 Schema 治理 + 读写分离 + 冻结语料防回归

### 支柱 1：四层正交版本契约与单一 Schema 注册表

消灭 8 种版本命名碎片，划清四条互不侵入的轴：

1. **Bundle 契约层（`state.json#run_schema_version`）**：整案代际号（`SUPPORTED_SCHEMA_MIN..RUN_SCHEMA_VERSION`），管控阶段机、门禁集合与跨文件语义不变量；**唯一读取入口**：封装 `readStateVersionOrFail` / 统一 `effectiveStateSchemaVersion`（含 `try/catch` 保护 `RUN_RECORD.md` 解析），彻底废除散落的 `stateSchemaVersion` 与裸 `state.run_schema_version` 传参。
2. **两阶段 `readState`（先判版本，再校字段）**：先用轻量对象检查读取 `run_schema_version`（与 `RUN_RECORD.md` 对账），若 `< SUPPORTED_SCHEMA_MIN` 或 `> RUN_SCHEMA_VERSION` 立即返回结构化 `UnsupportedSchemaResult`（绝不因 `v15` 新增 `phase`/`simulation.method`/`basis_digest_version: 3` 抢跑抛 `state.json 无法读取`）。
3. **单产物 Schema 层（统一 `schema: "<artifact>/<major>"`）**：引入单一零依赖声明式注册表（拟新建的 shared 层 `artifact-schemas` 模块），作为新产物写入、门禁校验、Cockpit 解析与 `gate-hints.ts`/模板生成对齐的单一事实源：
   - 统一新写入 JSON 产物的版本号为 `"<artifact>/<major>"`（如 `decision-brief/1`、`bizsim-timeseries/1`、`bizsim-basis/1`、`bizsim-model/1`、`bizsim-verdict/1`、`bizsim-sources/1`、`bizsim-ingest/1`）；通过**纯内存 Read Adapter** 兼容无字段/`schema: 1`/`schema_version: 1`/`v: 1` 的存量产物，绝不原地回写旧案。
   - **明确变更分类铁律**：
     - *Additive（不升版本）*：仅新增可选字段、放宽枚举、只读展示增强。
     - *Tightening / Breaking（必须升版本 + 显式版本门控）*：收紧校验正则/枚举/长度、新增必填项、变更字段形态、修改哈希算法或渲染契约——**一律严禁无门控回溯打红历史版本**。
4. **不可变算法版本层 & 包身份层**：
   - `basis_digest_version` 视为只追加不可变表：恢复 `v2` 的 `JSON.stringify` 算法，新增 `v3` 使用 `stableStringify`（后续任何改动必开 `v4`）。
   - `ASSESSMENT.md`/`FINAL.md` brief 区域绑定：历史版本（如 `v9..v13`）优先以 `brief_digest` + 结构完整性核验，不因当前包 `renderBriefText` 格式化微调逐字节打红旧案。
   - `agent_pack`（`behaviorDigest`/`assetsDigest`）：仅用于**未闭案继续写入**时的确认提示，不作为只读查看或终态归档案件的故障告警。

### 支柱 2：四级兼容策略与读写彻底分离

| 案件代际 | 只读查看（Cockpit Dossier / Process / Export） | 写入推进（`advance` / `calc` / `brief --write`） |
|---|---|---|
| **Current (`v14`)** | 全功能交互（What-If / Cashflow Lab、四向交叉校验） | 全量门禁；解开 `adoptionGuardsRejection` vs `syncBriefFacts` 死锁 |
| **Supported Historical (`v9..v13`)** | 纯内存 Read Adapter 按案自身 `run_schema_version` 渲染，不把新版写入门禁或未发生的 `adopt` 护栏塞入顶部红条；`closed`/`superseded` 不挂 `pack_drift` 故障 | 沿用原 `run_schema_version` + 显式 `accept-pack`（仅非终态）；不伪造高版本证据；体验新能力须从原 BP 重开新案 |
| **Legacy Read-only (`v7..v8` / unversioned)** | 解锁 `ProcessTab` 与只读 Basis/Scenarios/Panel 浏览，告别无链接死胡同与蓝点误报 | 仅保留历史兼容门禁；明确禁止 `brief --write` / 自动迁移（`R-028`） |
| **Unsupported (`<7` / `>14`)** | 两阶段精确识别，清晰双语提示「已退场 / 来自更新版本，请升级插件」，允许原始 `FINAL.md` 只读查阅 | 全部写入入口与 `runGate`/`runGates` 一致 fail-closed 拒绝 |

### 支柱 3：生命周期动词卫生契约

- **`bsim status`**：彻底只读（不写 `CURRENT.md`），或在显式 `--refresh-compass` 且非终态/已匹配包/受支持 schema 时才写。
- **`bsim accept-pack`**：修 `pack-id.ts` `unpinned` 判断顺序消除 `v7..v9` 无限循环；补写 `name`；**拒绝修改 `closed` / `superseded`**。
- **`bsim brief --write` / `--sync-facts`**：统一拒绝 `closed`/`superseded`/`blocked`；`--sync-facts` 强校验 `brief.schema === 'decision-brief/1'` 且不污染 `v9..v12`。
- **`bsim migrate-case` & `bsim rerun`**：消除跨代 `v11 state + v14 manual/template` 缝合怪（见 §5 Q4）；`bsim import` 无条件为 `bin/bsim` 设 `0o755`。
- **`process.ts`**：`stageOf` 先判终态（`closed + accepted_working_view/closed_unpublished → 'done'`，`superseded → 'superseded'`）再判 `blockedByGate`；对齐 `PHASE_GATES.closed` 与 `PHASE_LOG_GATES.closed` 中的 `trace`。

### 支柱 4：冻结版本黄金语料防回归（Frozen Schema Corpus）

在 `tests/fixtures/schema-corpus/` 固化脱敏最小真实快照：`{unversioned, v7, v8, v11, v12, v13, v14, v15-future}/`，挂入 `pnpm test`（不占 `GATE_LIST` 槽位）：
- 逐版本强断言：`basisDigest()` 逐位不变、`readState()` 两阶段分类正确、`buildProjection()` 无意外 `not_ready`/红条、`buildStudioDetail()` 与 `buildProcessDetail()` 零崩溃、`runGates()` 按案自身版本全绿（`v15-future` 返回明确不支持错误而非 `state.json 无法读取`）。
- 一旦未来任何提交原地改写哈希或无门控收紧校验，CI 立即真红拦下。

---

## 4. 四波落地蓝图（严守单活跃变更与 OpenSpec 预算）

| 波次 | OpenSpec 分类 | 核心内容与交付物 | 预计拆分变更数 |
|---|---|---|---|
| **Wave 1**<br>协议/摘要止血 + 冻结语料刹车 | `class: protected`<br>（需人类 `Approval`） | 1. `digest.ts` 恢复 `v2` (`JSON.stringify`) 并新增 `v3` (`stableStringify`)，新案切 `v3`<br>2. 统一唯一版本读取器 + `phaseGates` 禁 `undefined→14` + 两阶段 `readState`<br>3. `brief-core.ts` `formula_ref`/规则按版本分流；修复 `checkPanel` 吞异常、`checkFinal` `decision-brief/2` 漏洞、`runGate` 查 `isSupportedSchema`<br>4. 解开 `adoptionGuardsRejection` 与 `syncBriefFacts` 死锁，将采纳护栏移回 `H2 adopt` 边界；历史 `ASSESSMENT`/`FINAL` brief 区域按 digest 核验<br>5. `sources.ts` `COVERAGE_ROUTES`/`checkIngestManifestCoverage`、`what-if.ts:392`、单位与 5 态准入按 `v13` 分流<br>6. 落盘 `tests/fixtures/schema-corpus/` 黄金回归 | 2 个紧致变更（先核心 `state`/`digest`/`readState`+语料，再门禁分流+`brief` 解死锁） |
| **Wave 2**<br>生命周期动词与历史案写安全 | `class: protected`<br>（需人类 `Approval`） | 1. `pack-id.ts` 修 `unpinned` 判断顺序 + `pack-accept.ts` 补 `name` 与终态守卫<br>2. `bsim status` 只读守卫（不再先写 `CURRENT.md`）；`advance` 门禁通过后再写 `CURRENT.md`<br>3. `brief --write` / `--sync-facts` 终态与 `brief.schema` 守卫<br>4. `migrate-case` / `rerun` 消除跨代缝合怪；`import` 保留 `bin/bsim` `+x`；`bin/bsim.mjs` 补同 schema 检查 | 1–2 个变更 |
| **Wave 3**<br>统一 Schema 注册表 & 消除漂移 | `class: contract` | 1. 建立单一产物 Schema 声明模块，统一新产物 `schema: "<artifact>/<major>"`，补齐 `manifest.json`/`plan.json`/`_run-settings.json` 读校验<br>2. 修复 `cafe-payback`（补 `basis_digest_version`、`active_decision`、对齐列序/模板）与 `resolved_by` 4 向冲突、`studio.ts` `must_answer_questions`、`pack.ts:221` `not_computed` 字符串 bug、`what-if` `drivers[]` 门禁化<br>3. 收敛 PEV-A/C 模板、`gate-hints.ts` 分组枚举与缺失模板（`T-034`），接入 `checks/gates/pack.ts`（零新增门禁）<br>4. 同步修正过时 spec 文本与 `R-028` 文案（`v7..v14`） | 2 个变更 |
| **Wave 4**<br>Cockpit 只读体验、过程页与本地化收口 | `class: contract` | 1. `process.ts` `stageOf` 终态优先 + `PHASE_GATES.closed` 对齐 `trace` + `exceptionOf` 终态豁免<br>2. `closed`/`superseded` 降噪 `pack_compat`；`superseded` 视觉态与 CSS 补齐<br>3. 解锁 `v7`/`v8` `ProcessTab` 与只读 Basis/Scenarios/Panel 预览；修 `SessionHeaderChip` 蓝点与 `CaseDocActions` 导出缺陷<br>4. 修 `Cases` 误报 `state.json`、`POST /bizsim/run-settings` 500→400、单工作区符号链接爆炸、17 处原始英文透传、`IterationDiffCard` off-by-one、`EvidenceCoverageBar`、`SensitivityTornado`、`PanelSpectrumMatrix`（席位词典与可用性过滤）、`CashflowLab` AR 滑块、`tool-views` 跨轮污染 | 2 个变更（后端路由/投影 1 个，前端视图/字典 1 个） |

---

## 5. Owner 已定型的长远策略与工程拍板

> 已获人类授权（`approver: human: bowhead`，`date: 2026-12-28`，`decision: approved`），按以下长远策略分 4 波推进落地。

1. **四轴正交 Schema 治理与单一产物注册表**：
   - 整案代际 `run_schema_version` 收口到唯一版本读取器 + 两阶段 `readState`（先判版本区间、再校字段），确保已退场 `< MIN` 与未来 `> CURRENT` 版本均返回结构化不受支持分类而非误报 `state.json` 损坏。
   - 单产物 Schema 统一向 `schema: "<artifact>/<major>"` 收口，并由单一声明式注册表同时驱动写入校验、纯内存 Read Adapter、模板与 `gate-hints`（接入既有 `checks/gates/pack.ts`，严守 `GATE_LIST` 32/32 上限）。
   - 不可变算法（`basis_digest_version` 等）只追加、不原地修改：恢复 `v2` 为 `JSON.stringify`，新增 `v3` 使用 `stableStringify` 作为新案默认；历史 `v9..v13` `ASSESSMENT.md`/`FINAL.md` 简报区按 `brief_digest` 与结构完整性核验，不因格式化调整逐字节打红旧案。
   - 包身份 `agent_pack` 仅管控未闭案继续写入，不污染只读查看与终态案。
   - 严格执行 *Additive*（可无版本号增量演进）与 *Breaking / Tightening*（必须版本门控兼容或提窗剔除）分级纪律。
2. **读写彻底分离与终态不可变**：
   - 查看历史案/已闭案只走纯内存读取与展示，绝不将未发生的 `adopt` 护栏、新版写入门禁或包漂移变成顶部红条；`closed`/`superseded` 终态写保护且不被事后 `bsim check` FAIL 记录拖成阻塞；消除 `migrate-case`/`rerun` 造跨代缝合怪。
3. **Pre-MVP 滑动兼容窗口与淘汰准则（`T-028`）**：
   - 保留并修复 6 个有价值的真实 `v11` 业务案例（严守 `R-028`，零原地改盘、零伪造证据）；无价值的 `0.5.6` 旧沙盒坏样本直接剔除/重生成。
   - 当前 Wave 1–4 期间暂维持 `SUPPORTED_SCHEMA_MIN = 7` 以免中途搅动既有 `v7`/`v8` 夹具；待 4 波稳固后单开退场变更将 `SUPPORTED_SCHEMA_MIN` 上调至 `11`，成片清理 `v7..v10` 历史分支与测试夹具（`< MIN` 案以两阶段 `readState` 归类为平静只读「旧版归档」）。
4. **冻结黄金语料防回归**：
   - 在 `tests/fixtures/schema-corpus/` 固化脱敏最小真实代际样本（`unversioned`、`v7`、`v11`、`v14`、`v6-retired`、`v15-future`）并挂入 Vitest；任何无门控收紧或算法原地改动立即 CI 真红拦截。
5. **Wave 1 / Wave 2 `class: protected` 授权**：
   - 人类负责人 `human: bowhead` 已于 `2026-12-28` 批准本路线与 Wave 1/Wave 2 受保护面变更。
