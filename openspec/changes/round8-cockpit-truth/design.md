# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-1145` | legacy run without `run_schema_version` | pack_compat incompatible, action blocked | `tests/lib/cockpit/round8-cockpit-truth.spec.ts` :: `legacy run without run_schema_version keeps a compatible pack projection and can act` |
| `BUG-1146` | non-array `basis.items` / `sources.sources` / `research.urls` | buildProjection folds to empty, errors: [] | `tests/lib/cockpit/round8-cockpit-truth.spec.ts` :: `buildProjection surfaces malformed non-array basis, sources and research fields` |
| `BUG-1147` | corrupt `basis/sources.json` (`{bad`) | gate error, not readError; situation fault none | `tests/lib/cockpit/round8-cockpit-truth.spec.ts` :: `corrupt basis/sources.json is a readError that derives a corrupt situation` |
| `BUG-1148` | G18 symlink error in `/bizsim/cases` | row.error leaks the absolute symlink target | `tests/lib/cockpit/round8-cockpit-truth.spec.ts` :: `readCases error keeps symlink containment paths portable` |
| `BUG-1149` | 13 verdicts | reviewedStats seats 12 / distribution capped vs projection 13 | `tests/lib/cockpit/round8-cockpit-truth.spec.ts` :: `process reviewedStats use all verdicts and agree with the projection panel` |
| `BUG-1150` | corrupt `research/plan.json` | readCase error null though projection readErrors names it | `tests/lib/cockpit/round8-cockpit-truth.spec.ts` :: `readCases reports a corrupt research plan alongside the projection readErrors` |
| `BUG-1151` | valid base 1e-21 | driverBounds max < base (roundCoord toFixed(20) ⇒ 0) | `tests/lib/cockpit/round8-cockpit-truth.spec.ts` :: `driverBounds keeps a tiny valid basis value inside its [min, max]` |
| `BUG-1152` | v7..v11 state without `simulation` | projection.simulation method null while studio says what-if | `tests/lib/cockpit/round8-cockpit-truth.spec.ts` :: `buildProjection reports the legacy what-if simulation method` |
| `BUG-1199` | reportClientWarn with function/symbol | message undefined despite string type | `tests/lib/cockpit/round8-cockpit-truth.spec.ts` :: `client warning records always carry a string message for function or symbol errors` |

## Context

- Read-only projection plane: `cockpit/{projection,projection-enrichment,cases,process}.ts`, client contract `what-if-calc.ts`, `diagnostics.ts`.
- Canonical owners already exist: `effectiveStateSchemaVersion`, `simulationMethodOf`, `classifyTurnEnd`, `panelStats`; the projection had second implementations that drifted.
- Checked rejected: none: no active route for these projection truth fixes.

## Goals / Non-Goals

- Use the domain owners for legacy schema and method resolution; surface malformed/unreadable shapes as data in `errors`/`readErrors`; align process summary numbers with projection; portable error text; tiny-bounds arithmetic; robust diagnostics message.
- Non-goal: changing route auth, `vendor/dsh`, or the projection payload schema.

## Decisions

- `collectPackCompat(runDir, state)` → `effectiveStateSchemaVersion`; `simulation` → `simulationMethodOf(state)`.
- `basisStats` notes `basis/basis.json: items must be an array`; `sources` notes `basis/sources.json: sources must be an array`; research notes `research/plan.json: urls must be an array` (gate sibling via noteContent).
- `sourceIds(runDir, errors)` uses `noteArtifact` for read failures (GrammarError gate / readError otherwise).
- `readCase` runs `portableProjectionText` over its final error; `checkCaseArtifactReadErrors` adds research/plan.json.
- `readVerdicts` parses all names, returns full distribution/seats, slices only the display list to 12.
- `roundCoord` decimal cap 100; `formatError` falls back to `String(error)` / `Object.prototype.toString`.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `collectPackCompat` | no agent_pack → legacy | unsupported schema → incompatible | legacy absent schema → compatible | v12 normal | same | pure |
| `readVerdicts` | no dir → empty | bad JSON entry → error + omit row | — | 13 verdicts → seats 13, display 12 | same | pure |
| `extractWhatIfDrivers` | no derived → [] | NaN/invalid → skip | 1e-21 base stays in bounds | normal | same | pure |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `readCases` error | portable text (no absolute paths) | readError text named |
| `buildProjection` readErrors | symlink G18 → readError | unreadable JSON → readError |

## Alternatives

- Promote to openspec/rejected/: no (local projection truth fixes)

## Risks / Trade-offs

- Adding malformed-shape errors can make previously quiet projections show `errors`; that is the contracted fail-closed view.
- `readVerdicts` now reads all verdict files (bounded size by whole-verdict parse) to compute exact seats; the displayed list stays capped.

## Migration Plan

none
