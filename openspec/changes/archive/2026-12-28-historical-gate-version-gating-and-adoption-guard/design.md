# Design

## Context

- Touched DSH plugin plane: deterministic software plane only (`packages/bizsim-pack/src/lib/`). Zero `vendor/dsh/`, preset/skill, or client bundle changes.
- Checked rejected: R-023 (H2 adoption guards remain enforced at `decide --option adopt` and on post-adopt tampering), R-024 (all reads keep `caseFiles` and `document.ts`), R-026 (failure audit logging unchanged), R-028 (historical `v9–v13` cases evaluated read-only by version with zero disk edits), R-034 (`DECISION.json` stays the sole brief source and `FINAL.md` enforces `decision-brief/1`).

## Goals / Non-Goals

- Goals:
  - Resolve the `v13`/`v14` deadlock where deferred CRITICAL PEV findings made `writeBrief`/`checkBrief` fail pre-H2 or on `revise`/`reject`.
  - Version-gate `formula_ref` closed-registry validation (`v12+`), dated `revisit: YYYY-MM-DD` routes (`v12+`), scenario `conditional_refs` parity (`v13+`), and byte-exact brief-region body matching (`RUN_SCHEMA_VERSION`).
  - Close the `checkPanel` silent `readState` catch and the `checkFinal` missing `brief.schema` validation.
  - Keep `v11` corpus fully green across `checkBrief`, `checkSources`, and `buildProjection`.
- Non-Goals:
  - Changing `ask.recommended` integer index normalization (stays supported on `v9..v14`).
  - Modifying lifecycle write commands (`status`/`accept-pack`/`migrate-case`/`rerun`, Wave 2).

## Decisions

1. **Active-adopt guard helper (`brief-core.ts`)**: export `hasActiveAdoptDisposition(runDir)` checking `latestDecision(runDir, 'candidate_disposition', ['reviewed', 'validated', 'closed'])?.option === 'adopt'`. Apply `adoptionGuardsRejection` in `writeBrief`, `checkBrief`, and `checkFinal` only when `hasActiveAdoptDisposition(runDir)` is true; `ledger.ts` (`decide --option adopt`) and `hitl/egress.ts` (H2 `adopt` ask guard) stay unconditional.
2. **Versioned brief validation (`brief-core.ts`, `brief-readiness.ts`, `brief-render.ts`, `pack.ts`)**: add optional `schemaVersion` to `ValidateBriefOptions`, defaulting to `state.run_schema_version` or `RUN_SCHEMA_VERSION`. Enforce `isRegisteredFormulaId` on `crux[].formula_ref` and `change[].formula_ref` only when `effectiveVersion >= 12`; `v9–v11` accepts non-empty string refs. Pass `schemaVersion: effectiveStateSchemaVersion(runDir, state) ?? 0` at every call site with `runDir` + `state`.
3. **Versioned brief-region body check (`gates/brief.ts`, `gates/final.ts`, `pack.ts`)**: always verify markers, `brief_digest` equality, and placeholder absence on `v9+`. Check byte-exact `region.body === expectedBody` only when `version >= RUN_SCHEMA_VERSION`. In `gates/final.ts`, verify `raw.schema === BRIEF_SCHEMA` (`'decision-brief/1'`).
4. **Fail-closed state read in `checkPanel` (`gates/panel.ts`)**: when `state.json` exists, read it without swallowing errors; push `state: <msg>` on throw and `unsupportedSchemaError(version)` on `version > RUN_SCHEMA_VERSION`.
5. **Versioned `revisit:` (`gates/sources.ts`) and `conditional_refs` (`methods/what-if.ts`)**: use `LEGACY_COVERAGE_ROUTES` (`revisit:\s*\S+`) for `< 12` and `COVERAGE_ROUTES` (`revisit:\s*\d{4}-\d{2}-\d{2}`) for `>= 12`; check `stored.conditional_refs` parity in `checkWhatIfScenariosSection` only when `v13`.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `hasActiveAdoptDisposition` + `adoptionGuardsRejection` | no H2 row -> brief/FINAL skip; `decide --option adopt` enforces | corrupt `DECISION.json` blocks `adopt` and active-adopt checks | `v11` pre-H2 or `revise`/`reject` allowed; post-adopt tamper blocked | `v14` pre-H2 and `revise`/`reject` unblocked; `adopt` and post-adopt tamper blocked | reads `decisions/DECISIONS.md` ledger; session-independent | deterministic after fixing condition or recording `revise` |
| `checkPanel` state guard | absent `state.json` leaves `runId = null` (legacy fixture compat) | corrupt JSON pushes `state: ...` and fails closed | `v7–v13` skip `v14` anti-anchoring and `basis_refs` checks | `v15+` pushes `unsupportedSchemaError` and fails closed | read-only; session-independent | deterministic |
| `checkFinal` `brief.schema` guard | missing brief fails closed | non-object JSON fails closed | `v9–v13` accept `decision-brief/1`, bind by digest (no byte body diff) | `decision-brief/2` fails naming `schema` | read-only; session-independent | deterministic |
| `checkSources` versioned `revisit:` | no coverage row fails missing check | blank/invalid route fails | `<12` allows `revisit:T+7` | `>=12` requires `revisit: YYYY-MM-DD` | read-only; session-independent | deterministic |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `hasActiveAdoptDisposition` / `checkBrief` / `checkFinal` | `caseFiles` rejects escaping symlinks (`G18`) | caught via `isArtifactReadError` / `readJsonObject` and returned as error data |
| `checkPanel` | `caseFiles` rejects escaping symlinks | `readState` throw reported as `state: ...` instead of swallowed |

## Alternatives

- Remove `adoptionGuardsRejection` from `brief`/`final` altogether: rejected — would allow post-adopt bait-and-switch mutating `DECISION.json` to `conditional_go` with unsatisfied critical guards after H2 `adopt` was recorded.
- Require `v14` `renderBriefText` byte parity on `v9–v13`: rejected — breaks valid historical `ASSESSMENT.md`/`FINAL.md` briefs whenever cosmetic formatting changes.
- Promote to openspec/rejected/: no (local gate boundary scoping)

## Risks / Trade-offs

- Historical `v9–v13` brief regions skip byte-exact body comparison, but still enforce region markers, cryptographic `brief_digest`, and placeholder rejection — preserving tamper detection while eliminating cosmetic churn.

## Migration Plan

none — zero historical runs are modified on disk.
