# Proposal: artifact-schema-registry-and-drift-reconciliation

## Why

Persisted artifacts currently lack a unified schema registry, several readers silently accept or default unsupported schema versions (`manifest.json`, `_run-settings.json`, `research/{plan,results}.json`), and production templates, skills, specimens, gates, and consumers disagree on `what_would_resolve`/`resolved_by`, `not_computed`, `must_answer_questions`, and `scenarios/model.json#drivers[]`.

## 可观察断言

- 入口: `checks/gates/pack.ts`, `bsim check --gate scenario`, `bsim brief`, `bsim research`, `GET /bizsim/projection`
- 看到: 27 项落盘产物注册表受 `pack` 门禁守护（零新增第 33 门禁），读侧拒绝不支持版本，按模板写的 `what_would_resolve` 异议简报可达 `ready`，`not_computed: "false"` 不再误判为未计算，Studio 读取 `must_answer_questions`，非法 `drivers[]` 在 `scenario` 门禁失败，`cafe-payback` `active_decision` 归零
- 反例: 若在 `ingest-contract.ts` 删除 `schema !== 1` 校验或在 `brief-readiness.ts` 移除 `what_would_resolve`，`tests/contracts/artifact-schema-registry.spec.ts` 立即变红

## What Changes

- Add zero-`node:*` `packages/bizsim-pack/src/shared/artifact-schemas.ts` declaring all 27 persisted JSON/JSONL/Host artifact schemas and verify registry integrity, `templateRel` existence, and specimen `basis_digest_version`/`active_decision` invariants inside `checks/gates/pack.ts`.
- Fail closed on unsupported read-side schema versions across `validateIngestManifestShape`, `readRunSettingsResult`, `readPlan`, `readResults`, and `webEgressDecision`.
- Align `brief-readiness.ts` + `brief-core.ts` (`what_would_resolve`/`resolved_by`), `studio.ts` (`must_answer_questions`), `pack.ts` (strict boolean `not_computed`), `what-if.ts` (`checkWhatIfScenario` validates `drivers[]`), `specimens/cafe-payback` (`active_decision: null`), `PEV-C/VALIDATE.template.md`, `journal.md` template, `multi-period-cashflow/SKILL.md`, and `openspec/rejected/run.md` (`v7..v14`).
- 明确不做：不改 Cockpit UI 视图与 17 处英文透传（Wave 4）、不上调 `SUPPORTED_SCHEMA_MIN`（最终 `T-028` 退场变更）、不新增第 33 门禁。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `artifacts/decision-brief`: recognize `what_would_resolve` alongside `resolved_by` in readiness/normalization and require strict boolean `not_computed` detection.
- `run/lifecycle`: enforce `manifest.json` `schema: 1` validation and register all 27 persisted artifact schemas under the `pack` gate.

## Impact

- Owner files: `packages/bizsim-pack/src/shared/artifact-schemas.ts`, `checks/gates/pack.ts`, `packages/bizsim-pack/src/shared/ingest-contract.ts`, `packages/bizsim-pack/src/lib/run-settings.ts`, `packages/bizsim-pack/src/lib/research.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/lib/brief-readiness.ts`, `packages/bizsim-pack/src/lib/brief-core.ts`, `packages/bizsim-pack/src/cockpit/studio.ts`, `packages/bizsim-pack/src/lib/pack.ts`, `packages/bizsim-pack/src/lib/methods/what-if.ts`, `packages/bizsim-pack/specimens/cafe-payback/`, `packages/bizsim-pack/scaffold/templates/run/`, `packages/bizsim-pack/presets/lead/skills/multi-period-cashflow/SKILL.md`, `openspec/rejected/run.md`
- Compatibility: backward-compatible for valid v1 artifacts; rejects invalid versions and invalid `drivers[]` explicitly.
- Acceptance: `tests/contracts/artifact-schema-registry.spec.ts`, `tests/contracts/doc-structure.spec.ts`, `tests/lib/cockpit/specimen.spec.ts`, `tests/lib/run/run-settings.spec.ts`, and `pnpm verify:closeout`.

## Decomposition

- source_issue: `2026-12-28-artifact-schema-registry-and-drift-reconciliation`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: cohesive contract family covering the single artifact schema registry and its read/gate/consumer drift fixes
- not_split_because: shared registry and drift checks validate together in one contract suite
- landing_order: 1. `artifact-schema-registry-and-drift-reconciliation`

## Change Focus

- primary owner: `packages/bizsim-pack/src/shared/artifact-schemas.ts` & `checks/gates/pack.ts`
- seam: protocol
- bounded question: Which persisted artifact schemas exist, and where do readers, gates, templates, and consumers diverge?
- adjacent contracts: `artifacts/decision-brief`, `run/lifecycle`
- evidence seam: `tests/contracts/artifact-schema-registry.spec.ts`
- not in scope: Wave 4 Cockpit UI/process polish, `SUPPORTED_SCHEMA_MIN` retirement (`T-028`)
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/shared/artifact-schemas.ts`
- discovery entry: `checks/gates/pack.ts`
- earliest capture layer: `tests/contracts/artifact-schema-registry.spec.ts`
