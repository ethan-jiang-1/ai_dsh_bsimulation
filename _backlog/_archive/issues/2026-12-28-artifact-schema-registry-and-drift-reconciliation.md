---
status: 已结
opened: 2026-12-28
type: Task
review: user
reviewed: 2026-12-28
reviewer: human:bowhead
review_note: AC1: tests/contracts/artifact-schema-registry.spec.ts + checks/gates/pack.ts (27 entries); AC2: tests/contracts/artifact-schema-registry.spec.ts + tests/lib/run/run-settings.spec.ts (manifest/settings/research/egress fail closed); AC3: tests/contracts/artifact-schema-registry.spec.ts (what_would_resolve ready, strict boolean not_computed, must_answer_questions); AC4: tests/contracts/artifact-schema-registry.spec.ts + tests/lib/cockpit/specimen.spec.ts (drivers[] gate, cafe-payback active_decision null); AC5: tests/contracts/preset-instruction-truth.spec.ts + tests/evidence/snapshot-scenarios.e2e.ts + openspec/rejected/run.md.
---

# Issue: 建立统一产物 Schema 注册表并消除生产/校验/消费漂移（Wave 3）

> 来源调研：[_backlog/_archive/research/2026-12-28-output-schema-compat-and-legacy-audit/README.md](../research/2026-12-28-output-schema-compat-and-legacy-audit/README.md)

## 问题与期望结果

当前仓库没有统一的落盘产物 Schema 注册表，多个读取器漏检版本字段，且生产模板/Skill/样本 ↔ 门禁 ↔ UI/导出之间存在多项真实漂移：
1. `input/materials/manifest.json`（`ingest-contract.ts`）、`_run-settings.json`（`run-settings.ts` 读路径）、`research/{plan,results}.json`（`research.ts` 与 `egress.ts`）未 fail-closed 拒绝不支持的版本号。
2. `against.dissent[].resolved_by` 与 `what_would_resolve` 四向撕裂（按模板撰写的异议简报永远无法达到 `ready`）。
3. `pack.ts:220` 把任意非空字符串 `not_computed`（包括 `"false"`）误判为 `true`；`studio.ts:489` 丢弃 `must_answer_questions`；`what-if.ts` 仅在 Studio 读路径校验 `drivers[]`，未在 `checkWhatIfScenario` 门禁校验。
4. `cafe-payback` 仍残留 `active_decision: "D-001"`（应为 `null` 或 `DEC-*`）；`PEV-C/VALIDATE.template.md` 残留旧路径与漏枚举；`journal.md` 模板权限说明与 `OWNERS.md`/`egress.ts` 冲突；`multi-period-cashflow/SKILL.md` 漏列 `payback_kind` 与 `--project`；`openspec/rejected/run.md` `R-028` 仍写 `v7..v11`。

期望结果：
- 新建零 `node:*` 依赖的统一产物 Schema 注册表 `packages/bizsim-pack/src/shared/artifact-schemas.ts`（覆盖全部 27 项落盘 JSON/JSONL/Host 文件），接入既有 `checks/gates/pack.ts`（不增第 33 门禁）。
- 补齐 `manifest.json`、`_run-settings.json`、`research/{plan,results}.json` 与 `webEgressDecision` 的读侧版本 fail-closed 校验。
- 修复上述生产↔门禁↔消费漂移、样本与过时文档/规则文本。

## 当前情况

Wave 1（`8b17571a`、`a9b98446`）与 Wave 2（`8897a2fc`、`f8344955`）均已完成归档提交。

## 未决问题

无。

## 下一步

按 `## Change map` 落地 `artifact-schema-registry-and-drift-reconciliation`（`class: contract`）。

## 方案与取舍

- 已核查 `openspec/rejected/`：`R-019`、`R-024`、`R-028`、`R-032`、`R-034`。
- 已核查 `openspec/triggers.md`：`T-034`（模板与字段对齐，本波修正 PEV-C/journal/skill 漂移）。
- 取舍：严守 `GATE_LIST` 32/32 上限，将注册表完整性与样本字段校验直接接入既有 `checks/gates/pack.ts`。

## OpenSpec 落点

- capability: `openspec/specs/artifacts/decision-brief`, `openspec/specs/run/lifecycle`
- 入口: `bsim check --gate scenario`, `bsim brief`, `bsim research`, `GET /bizsim/projection`, `checks/gates/pack.ts`
- 看到: 27 项产物注册表受 `pack` 门禁守护，读侧拒绝错误版本，按模板写的 `what_would_resolve` 简报可达 `ready`，`not_computed: "false"` 不再误判，`studio.ts` 读取 `must_answer_questions`，非法 `drivers[]` 被 `scenario` 门禁拦截
- 反例: 若在 `ingest-contract.ts` 移除 `schema !== 1` 或在 `brief-readiness.ts` 移除 `what_would_resolve`，`tests/contracts/artifact-schema-registry.spec.ts` 立即变红
- 证据面: `tests/contracts/artifact-schema-registry.spec.ts`, `tests/contracts/doc-structure.spec.ts`, `tests/lib/cockpit/specimen.spec.ts`, `tests/lib/run/run-settings.spec.ts`
- 明确不做: 不改 Cockpit UI 视图与 17 处英文透传（Wave 4）、不上调 `SUPPORTED_SCHEMA_MIN`（最终 `T-028` 退场变更）、不新增第 33 门禁

## 验收标准

- AC1: `ARTIFACT_SCHEMA_REGISTRY` 完整覆盖 27 项落盘 JSON/JSONL/Host 产物并接入 `checks/gates/pack.ts`（含 `templateRel` 与 `cafe-payback` `basis_digest_version === 3` / `active_decision` 校验）。
- AC2: `validateIngestManifestShape` 拒 `schema !== 1`；`readRunSettingsResult` 拒 `v !== 1`；`readPlan`/`readResults` 与 `webEgressDecision` 拒 `schema !== 1`。
- AC3: `readiness()` 认可 `what_would_resolve`（无 `resolved_by`）达成 `'ready'` 且 `brief-core.ts` 内存折叠两字段；`detectDeterministicCalc()` 严格判 `row.not_computed === true`；`buildStudioDetail` 读取 `must_answer_questions`。
- AC4: `checkWhatIfScenario` 校验 `model.drivers[]`（复用 `validateDeclaredDrivers`）；`cafe-payback` `active_decision` 归零。
- AC5: 修正 `PEV-C/VALIDATE.template.md`、`journal.md` 模板、`multi-period-cashflow/SKILL.md` 及 `openspec/rejected/run.md` (`v7..v14`)。

## Change map
- change_count: 1
- changes: artifact-schema-registry-and-drift-reconciliation
- why_this_many: 单一契约家族（统一产物 Schema 注册表与生产/校验/消费漂移对账），仅触达 2 个 capability
- not_split_because: 注册表校验与读侧/消费侧漂移修复共享同一契约回归套
- landing_order: 1. artifact-schema-registry-and-drift-reconciliation

## 落地关联

- change: `artifact-schema-registry-and-drift-reconciliation` (archived 2026-12-28)
