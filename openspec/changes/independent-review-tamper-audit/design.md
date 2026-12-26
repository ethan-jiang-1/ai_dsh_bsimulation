# Design

## Context

- Touched DSH plugin plane(s): deterministic software plane (gates, shared tamper audit, publish provenance check, read-only projection field).
- Checked rejected: `R-021` (never copy session logs into cases; preserve offline receipt-only `publish` when `DSH_HOME` is unset or log is absent/unreadable), `R-023` (independent PEV and blind panelist sessions, human decision proof reconciliation), `R-028` (strict `v14` gating preserving `v7–v13` compatibility).

## Goals / Non-Goals

- Goals: single shared `tamper-audit.ts` covering `VALIDATE.md` and `panel/verdicts/*.json`; non-fluff anchored v14+ PEV `Hook results.evidence`; structured 3-state `validator_provenance`; v14+ `checkTrace` independent `panelist` session count, no Lead/single-seat ghostwriting, and human receipt reconciliation; `publishRun` readable-log `session_verified` check; read-only `has_deterministic_calc` on `RunProjection`.
- Non-Goals: changing `vendor/dsh/`, altering `panel/brief.md` anti-anchoring (Issue `04`), or building client UI components (Issue `06`).

## Decisions

1. **Extract `src/lib/tamper-audit.ts`**: zero duplicated shell/write parsing between `gates/pev.ts` and `gates/trace.ts` (preserving `pnpm dup` = 0 and BUG-586/741/750 `cp VALIDATE.md /tmp/x` read exemption).
2. **`leadCache.logPresent` guard**: `checkPev` reports `validator_provenance: 'session_verified'` ONLY when `configuredHome` is non-empty, `state.session_id` is set, the session log actually exists and was read (`logPresent && !logError`), and zero validator/tampering errors occurred; otherwise `'unverified_no_home'` (no `DSH_HOME`) or `'unverified_no_session'`.
3. **Scoped `publishRun` enforcement**: check `validator_provenance === 'session_verified'` strictly inside `publishFromSessionLog` after confirming the session log was readable (`found.ok`) on `v14+` non-`quick_review` runs, preserving `R-021` portable receipt-only publishing.
4. **Pure read-only `has_deterministic_calc`**: computed from `scenarios/model.json`, `scenarios/timeseries.json`, and `assessment/DECISION.json` (`false` when `derived_not_applicable_reason` is non-empty, or `brief.change` is non-empty and all rows are `not_computed`, or no computed outputs exist).

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `checkPev` anchor evidence + `validator_provenance` | fails missing evidence; reports `unverified_no_home`/`unverified_no_session` | rejects fluff / `< 8` non-space / anchorless evidence | `v7–v13` exempt from anchor rule | `v14+` enforces anchor rule + 3-state provenance | audits Lead log strictly against `state.session_id` | passes after anchored evidence & validator child exist |
| `checkTrace` panelist independence + receipt check | fails missing `panelist` children | reports unreadable child/Lead log | `v7–v13` keeps prior `>= 1` rule | `v14+` requires `>= max(3, verdicts)`, 0 Lead writes, `<= 1` verdict/seat, human proofs, `session_verified` | audits Lead + each catalogued `panelist` child | passes once independent seats write distinct verdicts |
| `publishRun` readable-log provenance | offline receipt-only stays allowed (`R-021`) | unreadable log falls back to receipt-only (`R-021`) | `v7–v13` & `quick_review` exempt | `v14+` non-`quick_review` with readable log requires `session_verified` | uses linked `state.session_id` | passes once `checkPev` is `session_verified` |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `tamper-audit.ts` / `checkTrace` / `publishRun` | case reads via `caseFiles` / `readJsonObject` fail closed | unreadable Lead/child log reports `logError` (never throws); `publishRun` preserves `R-021` receipt-only on unreadable log |

## Alternatives

- Duplicating `mutatingValidateToolCall` inside `gates/trace.ts` (lost: violates DRY and fails `pnpm dup`).
- Enforcing `session_verified` unconditionally in `publishRun` (lost: violates `R-021` offline/portable receipt-only publish).
- Promote to openspec/rejected/: no (covered by `R-021`, `R-023`, and `R-028`)

## Risks / Trade-offs

- Existing v14 test fixtures with stub `Hook results.evidence` (`"ok"`, `"the artifact was read"`) or single `panelist` child sessions must be updated cleanly (preserving explicit `v13` exemption tests).

## Migration Plan

- Applies strictly to `v14+` runs (`RUN_SCHEMA_VERSION = 14` already landed in Change 1/2). `v7–v13` and `specimens/cafe-payback` (`v12`) remain exempt.
