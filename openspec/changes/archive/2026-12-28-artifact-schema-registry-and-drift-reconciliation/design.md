# Design

## Context

- Touched DSH plugin plane: deterministic software plane plus one lead skill doc (`multi-period-cashflow/SKILL.md`) and shipped run templates. Zero `vendor/dsh/` or client UI component changes.
- Checked rejected: R-019, R-024, R-028, R-032, R-034.

## Goals / Non-Goals

- Goals:
  - Create one zero-`node:*` declarative registry (`ARTIFACT_SCHEMA_REGISTRY`, 27 persisted JSON/JSONL/Host entries) checked by existing `checks/gates/pack.ts` (preserving `GATE_LIST` 32/32 cap).
  - Fail closed on unsupported version fields in `manifest.json`, `_run-settings.json`, `research/plan.json`, `research/results.json`, and `webEgressDecision`.
  - Reconcile `what_would_resolve`/`resolved_by`, `not_computed`, `must_answer_questions`, `drivers[]` gate validation, `cafe-payback` `active_decision`, `PEV-C/VALIDATE.template.md`, `journal.md`, `multi-period-cashflow/SKILL.md`, and `openspec/rejected/run.md` (`v7..v14`).
- Non-Goals:
  - Renaming on-disk legacy `v: 1` or `schema: 1` keys in place (R-028).
  - Changing Cockpit UI components or English leak strings (Wave 4).

## Decisions

1. **Registry module (`src/shared/artifact-schemas.ts`)**: zero-`node:*` readonly array covering all 27 persisted files with `id`, `pathPattern`, `owner`, `versionField`, `currentVersion`, `authoritative`, and optional `templateRel`. Checked in `checks/gates/pack.ts`.
2. **Read-side version fail-closed**: reject `schema !== 1` in `validateIngestManifestShape` (when present), `readPlan`, `readResults`, and `webEgressDecision` (`BIZSIM_ERROR_CODES.WEB_PLAN_UNREADABLE`); reject `v !== 1` in `readRunSettingsResult` (when present) returning `settings-unreadable`.
3. **Consumer & gate drift alignment**:
   - `brief-readiness.ts`: accept either `what_would_resolve` or `resolved_by` so template-authored briefs reach `ready`.
   - `brief-core.ts`: fold `what_would_resolve: stringOfBrief(item.what_would_resolve ?? item.resolved_by)` in memory without rewriting disk.
   - `studio.ts`: read `v.must_answer ?? v.must_answer_questions`.
   - `pack.ts`: require strict `row.not_computed === true`.
   - `what-if.ts`: extract shared driver-domain collector reused by both `checkWhatIfScenario` (when `model.drivers !== undefined`) and Studio projection to avoid duplication.
   - Fix `cafe-payback` `active_decision: null`, `CURRENT.md` `active_decision: none`, `PEV-C/VALIDATE.template.md`, `journal.md`, `multi-period-cashflow/SKILL.md`, and `openspec/rejected/run.md`.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `validateIngestManifestShape` `schema` | omitted allowed for partial callers | `schema: "1"` pushed as error | `schema: 2` pushed as error | `schema: 1` passes | pure function | deterministic |
| `readRunSettingsResult` `v` | omitted allowed (defaults to `v: 1`) | `v: "bad"` returns `settings-unreadable` | `v: 2` returns `settings-unreadable` | `v: 1` returns ok | workspace-scoped | file untouched |
| `readPlan` / `readResults` / `webEgressDecision` `schema` | omitted defaults safely for legacy fixtures | non-1 `schema` throws / denies | `schema: 2` throws / denies `WEB_PLAN_UNREADABLE` | `schema: 1` passes | session-independent | file untouched |
| `checkWhatIfScenario` `drivers[]` | omitted `drivers` skips check | non-array / bad `basis_id` fails | `min > base` / unaligned step fails | valid drivers pass | read-only | deterministic |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `checks/gates/pack.ts` + read-side checks | existing `lstatSync` / `readJsonObject` symlink checks preserved | returns typed error data without throwing raw parser noise |

## Alternatives

- Add a 33rd gate in `GATE_LIST`: rejected — `GATE_LIST` is full at 32/32; plug into `checks/gates/pack.ts`.
- Promote to openspec/rejected/: no (local contract alignment)

## Risks / Trade-offs

- If an older run carries `drivers[]` violating bounds, `bsim check --gate scenario` now catches it early instead of passing the gate and failing later in Cockpit Studio.

## Migration Plan

none — zero historical runs are modified on disk.
