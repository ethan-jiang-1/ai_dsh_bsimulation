# Design

## Context

- Deterministic software plane + model-visible agent plane (`DECISION.template.json` + `synthesize/SKILL.md` body only; `preset.patch.yml` and YAML frontmatter untouched).
- Checked rejected: R-028 (v9–v12 runs stay exempt from v13 cross-check), R-034 (`DECISION.json` remains sole brief source), R-035 (opposing expert panelists cannot be dropped or averaged away).

## Goals / Non-Goals

- Goals: Reconcile `v13+` `DECISION.json` deterministically against (1) `basis/basis.json`, (2) `scenarios/model.json` or `scenarios/timeseries.json` respecting `effect_kind`, (3) `panel/verdicts/*.json` (`oppose`/`strong_oppose`), and (4) newest `pev/a` & active/comparison-set `pev/c` `VALIDATE.md` + `DISPOSITION.md`; expose structured `crossCheck` on `GateCheckResult`; add locked `bsim brief --sync-facts`.
- Non-Goals: Cockpit trust-proof strip UI (Issue `06`), v14 human ask receipts / tamper audit (Issue `03`), or auto-migrating `v9–v12` runs.

## Decisions

1. **Single-owner module (`src/lib/brief-crosscheck.ts`)**: Splits verification into `crossCheckBasis`, `crossCheckScenarios`, `crossCheckPanel`, and `crossCheckValidation`, keeping every helper focused and well below complexity 40. Same module powers `checkBrief` and `syncBriefFacts`.
2. **Exact `effect_kind` matching**: For non-`not_computed` `change[]` rows, `delta` compares strictly against `scenarios[].deltas[metric_id]` (`what-if`) or `strategy - base` (`multi-period-cashflow`, rounded with `roundCashflow2`), never against base levels; `level`/`duration`/`ratio`/`ending_cash` compare against `derived[].output` (or specified scenario output) / `computed.summary`.
3. **Run-type exemptions**: `quick_review` exempts Panel and PEV dimensions (`exempt`); `stress_test` and `decision_review` enforce both whenever artifacts exist (and reject `assessment` falsely claiming `pass` when no `pev/a/iter-*` exists).
4. **Deferred finding normalization**: `DISPOSITION.md` rows with `disposition: defer` whose `VALIDATE.md` finding severity is `CRITICAL` or `MAJOR` (case-insensitive) must appear in `instrument.validation.conditions[]` with normalized lowercase `severity` (`critical`|`major`) and `status !== 'satisfied'`.
5. **Safe `--sync-facts`**: Under `withGuardedCaseLock`, `syncBriefFacts` preflights `DECISION.json` as a contained writable regular file (no symlinks), refuses `v < 9` or `closed` runs, preserves all authored judgment fields (`call`, `criteria`, `ask`, `crux`, `against.red_team`), syncs objective facts atomically via `writeTransaction(..., { rejectSymlinks: true })`, and supports optional `--write` chaining in the same lock.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `crossCheckBrief` | `basis.json` missing/absent fails Dim 1 on `v13+`; absent panel/PEV exempt on `quick_review` | non-object/corrupt JSON, invalid `B-*`, uncomputed `formula_ref`, missing `metric_id`/`scenario_id` fails closed | `v9–v12` returns `applied: false` with 4 `'exempt'` dimensions | `v13+` enforces all 4 dimensions and emits structured `BriefCrossCheckReport` | stateless read-only gate check | passes once ledgers & `DECISION.json` reconcile |
| `syncBriefFacts` | missing `DECISION.json` fails cleanly without creating it | invalid JSON or non-array ledgers fails without mutating disk | `v < 9` or `closed` run refused | `v9+` open run syncs objective facts atomically | locked via `withGuardedCaseLock` | idempotent re-run produces identical output |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `crossCheckBrief` & `syncBriefFacts` | `caseFiles` / `assertContainedPath(rejectSymlinks: true)` rejects symlinked `DECISION.json` or ledger targets | read failures return structured `{ ok: false, errors }` (no raw throw) |

## Alternatives

- Separate unlinked cross-check scripts or duplicated logic in `projection.ts`: rejected (single source in `brief-crosscheck.ts`).
- Comparing `delta` rows loosely against any numeric output: rejected (defeats `#1` accuracy).
- Promote to openspec/rejected/: no (local hardening enforcing existing `R-028`/`R-034`/`R-035`)

## Risks / Trade-offs

- Shared fixture `tests/helpers/brief.ts#sampleBrief` previously hardcoded `effect: 119264` and `assessment: 'not run'`; aligning it dynamically with on-disk ledgers keeps existing `v13` tests truthful without weakening `crossCheckBrief`.
- `synthesize/SKILL.md` is 3,637 B with a 4,096 B ceiling (459 B headroom); tightening prose keeps it cleanly below 3,900 B while preserving all contract-tested tokens.

## Migration Plan

`v9–v12` historical runs stay exempt (`applied: false`); new `v13+` runs carry optional machine-link fields and run `--sync-facts` before `--write`.
