---
status: 已结
opened: 2026-12-28
type: Task
review: user
reviewed: 2026-12-28
reviewer: human:bowhead
review_note: AC1: tests/lib/run/schema-corpus.spec.ts + tests/lib/cockpit/specimen.spec.ts (v2 JSON.stringify restored, v3 stableStringify default, cafe-payback v3); AC2: tests/lib/run/schema-corpus.spec.ts (two-phase readState, >CURRENT fail-closed, incompatible projection); AC3: tests/lib/run/schema-corpus.spec.ts + tests/contracts/owner-pair-parity.spec.ts (effectiveStateSchemaVersion + v0 fallback + frozen corpus); AC4: tests/lib/run/schema-corpus.spec.ts (v12+ formula_ref/revisit, v13+ conditional_refs, v14-only byte brief body); AC5: tests/lib/run/schema-corpus.spec.ts + tests/lib/run/round1-protocol-evidence.spec.ts (H2 adopt-scoped guards, checkPanel corrupt state fail-closed, checkFinal decision-brief/1); AC6: read-only empirical audit on all 6 runtime/default-bsim-workspace/runs/ v11 cases (6/6 digestMatch, 6/6 basisOk, 6/6 sourcesOk, 6/6 ready_with_gaps, 5/6 briefOk, 4/6 zero projErrors, zero disk writes).
---

# Issue: 修复产物 Schema 协议、摘要算法与历史门禁边界（Wave 1）

> 来源调研：[_backlog/_archive/research/2026-12-28-output-schema-compat-and-legacy-audit/README.md](../research/2026-12-28-output-schema-compat-and-legacy-audit/README.md)

## 问题与期望结果

存量 6 个真实 `v11` 业务案例在当前包（`v14`）打开即报多项错误，且存在多处系统性 Schema/协议断裂：
1. `commit b5975d68` 原地把 `canonicalLedger` 从 `JSON.stringify` 改为 `stableStringify` 却未升 `basis_digest_version`（导致 6/6 `v11` 案 `basis_digest mismatch`）。
2. `validateState()` 抢在 `isSupportedSchemaVersion()` 前校验枚举/方法/`basis_digest_version`，导致 `< SUPPORTED_SCHEMA_MIN` 与 `v15+` 案被误报为 `state.json` 损坏；`runGate`/`runGates` 也未拦截未来版本。
3. 多处读取器未统一走 `effectiveStateSchemaVersion`，且 `phaseGates(..., undefined)` 默参 `RUN_SCHEMA_VERSION = 14`，把无版本号老案误当作 `v14`。
4. `brief-core.ts` 无门控收紧 `formula_ref`、`sources.ts` 无门控收紧 `revisit: YYYY-MM-DD`、`what-if.ts` 未按 `v13` 门控 `scenarios[].conditional_refs`、`gates/brief.ts` 与 `gates/final.ts` 对历史 `v9..v13` 简报区逐字节比对当前渲染文案。
5. `adoptionGuardsRejection` 在 `writeBrief`/`checkBrief`/`checkFinal` 无条件阻断（甚至 pre-H2 或 `revise`/`reject`），在 `v13`/`v14` 形成延期 CRITICAL PEV 发现死锁；`checkPanel` 吞掉 `readState` 异常；`checkFinal` 漏检 `brief.schema !== 'decision-brief/1'`。

期望结果：
- 恢复 `basis_digest_version: 2` 为 `JSON.stringify` 并新增 `v3` (`stableStringify`) 作为新案默认，固化 `tests/fixtures/schema-corpus/` 黄金回归。
- 落地两阶段 `readState`、`runGate`/`runGates` 未来版本 fail-closed、以及统一 `effectiveStateSchemaVersion` + 显式 `0` fallback。
- 将 `formula_ref`、`revisit:`、`conditional_refs`、`brief` 渲染体比对按版本门控，并将 `writeBrief`/`checkBrief`/`checkFinal` 的采纳护栏收敛到有效 H2 `adopt` 边界；修补 `checkPanel` 吞异常与 `checkFinal` `brief.schema` 校验。
- 6 个存量 `v11` 案零原地改盘下通过 `basisDigest`、`checkBrief`、`checkSources` 校验。

## 当前情况

调研结论已落盘于 `_backlog/_archive/research/2026-12-28-output-schema-compat-and-legacy-audit/README.md` 及其 4 份材料文件，并获人类负责人 `human: bowhead`（`2026-12-28`）批准推进 Wave 1（`class: protected`）。

## 未决问题

无。

## 下一步

按 `## Change map` 顺序依次创建并归档两个 `class: protected` OpenSpec 变更：`schema-version-and-digest-compat` → `historical-gate-version-gating-and-adoption-guard`。

## 方案与取舍

- 已核查 `openspec/rejected/`：
  - `openspec/rejected/run.md`：`R-019`（单写者，不加第二状态文件）、`R-024`（不绕过 `document.ts`/`caseFiles`）、`R-026`（保留 `bsim check` FAIL 记账）、`R-028`（不静默原地迁移或篡改历史案，通过版本门控兼容与只追加算法演进）。
  - `openspec/rejected/artifacts.md`：`R-032`（算式与 `BASIS.md` 分离）、`R-034`（`DECISION.json` 为唯一简报真源）。
- 已核查 `openspec/triggers.md`：`T-028`（`v7..v10` 提窗退场留待 4 波稳固后单开退场变更，本波暂保持 `SUPPORTED_SCHEMA_MIN = 7`）、`T-034`（模板/字段可学性治理留待 Wave 3）。
- 取舍：
  - `runGate`/`runGates` 仅对 `> RUN_SCHEMA_VERSION`（`v15+`）直接 fail-closed，保留既有 `<7` 单门禁兼容测试（`did-settlement`/`scenario`/`iteration-binding`/`defensive-coverage`）；`<7` 继续由 `checkAgentPack`/`all`/`advance`/`accept-pack`/`mutateState` 拦住。
  - `ask.recommended` 数字索引保持兼容 `v9..v14`（遵循既有 `pack.e2e.ts` / `brief.e2e.ts` 契约）。
  - 不在 `state.ts` 新增导出名（保持 `tests/contracts/module-surface.spec.ts` 冻结表面）。

## OpenSpec 落点

- capability: `openspec/specs/artifacts/basis`, `openspec/specs/run/protocol`, `openspec/specs/artifacts/decision-brief`, `openspec/specs/run/gates`
- 入口: `bsim digest`, `bsim check --gate all|brief|final|panel|sources`, `GET /bizsim/projection`
- 看到: `v11` 存量案 `basis_digest`（`basis_digest_version: 2`）与新案（`v3`）并存且不互破，`v15+`/`<MIN` 明确报不支持版本而非 `state.json` 损坏，pre-H2 与非 `adopt` 简报不再被采纳护栏死锁或误报红错，历史 `v9..v13` 简报区按 digest 校验
- 反例: 在 `digest.ts` 把 `v2` 改回 `stableStringify`、在 `state.ts` 跳过两阶段版本检查、或在 `gates/brief.ts` 对未 `adopt` 案无条件拦 `adoptionGuardsRejection` 时，对应 `schema-corpus.spec.ts` / `brief` / `state` 测试必须转红
- 证据面: 新增冻结语料回归套 `schema-corpus.spec.ts`（随 Wave 1 落盘），以及 `tests/lib/run/state.e2e.ts`, `tests/lib/gates/sources.spec.ts`, `tests/lib/gates/brief.e2e.ts`, `tests/lib/cockpit/specimen.spec.ts`, `tests/lib/cockpit/projection-v9.spec.ts`
- 明确不做: 不在本波改动生命周期写动词（Wave 2）、不建统一 Schema 注册表（Wave 3）、不改 Cockpit 过程页/UI 组件（Wave 4）、不原地修改 `runtime/default-bsim-workspace/runs/`、不上调 `SUPPORTED_SCHEMA_MIN`（留待后续 `T-028` 退场变更）

## 验收标准

- AC1: `basisDigest` 对 `basis_digest_version: 2` 恢复 `JSON.stringify`、新增 `v3` (`stableStringify`) 并设为 `newState()` 默认；`packages/bizsim-pack/specimens/cafe-payback` 切至 `v3` 且全门禁绿灯。
- AC2: 两阶段 `readState` 让 `v6-retired` 与 `v15-future` 返回明确版本不受支持结果而不误报 `state.json` 损坏；`runGate`/`runGates` 对 `> RUN_SCHEMA_VERSION` fail-closed；`buildProjection` 返回 `pack_compat.status === 'incompatible'`。
- AC3: `effectiveStateSchemaVersion` 统一收敛版本读取，无版本号案在 `nextGate`/`phaseGates`/`structure`/`projection` 按 `0` 处理而非误套 `v14`；`tests/fixtures/schema-corpus/` 黄金语料全部通过回归测试。
- AC4: `crux[].formula_ref`/`change[].formula_ref` 封闭注册校验门控到 `v12+`、`COVERAGE_ROUTES` `revisit: YYYY-MM-DD` 门控到 `v12+`、`what-if` `scenarios[].conditional_refs` 门控到 `v13+`、`brief` 区域逐字节正文比对门控到当前 `v14`（`v9..v13` 仍强制 `brief_digest` 与占位符校验）。
- AC5: `writeBrief`/`checkBrief`/`checkFinal` 仅在存在有效 H2 `adopt` 决议时校验 `adoptionGuardsRejection`（pre-H2 与 `revise`/`reject` 解除死锁，`decide --option adopt` 与 post-adopt 篡改仍被拦截）；`checkPanel` 不再吞掉 `state.json` 异常；`checkFinal` 拒绝 `brief.schema !== 'decision-brief/1'`。
- AC6: 在零改盘前提下，只读实测 `runtime/default-bsim-workspace/runs/` 全部 6 个 `v11` 存量案，`basisDigest === state.basis_digest` 达到 6/6，`checkBrief` 与 `checkSources` 不再出现上述未门控误报。

## Change map
- change_count: 2
- changes: schema-version-and-digest-compat, historical-gate-version-gating-and-adoption-guard
- why_this_many: 按 OpenSpec 能力边界（<=2 capabilities/change）拆为两步：先落底层协议/摘要版本与冻结语料防线，再落历史门禁版本分流与 adopt 护栏解死锁
- not_split_because: 每步均处于同一受保护协议/门禁合同面内，再细拆会割裂单侧契约与语料验证
- landing_order: 1. schema-version-and-digest-compat -> 2. historical-gate-version-gating-and-adoption-guard

## 落地关联

- change: `schema-version-and-digest-compat` (archived 2026-12-28)
- change: `historical-gate-version-gating-and-adoption-guard` (archived 2026-12-28)
