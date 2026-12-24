# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-1138` | class history only survives in `escape-stats` after GC | `host-tool-guard-boundary` reads round 0 though 7 archived bugs named it | `tests/checks/analyze/round8-defect-class-truth.test.ts` :: `class roundDates cover the escape-stats dates lost when archived cards were pruned` |
| `BUG-1139` | class asset is a symlink to `/etc/hosts` | `assetFileProblem` returns null, gate passes | `tests/checks/analyze/round8-defect-class-truth.test.ts` :: `class asset containment rejects a repo symlink whose target is outside the repo` |
| `BUG-1140` | class asset glob `[.][.]/outside*.ts` | glob matches outside the repo and passes | `tests/checks/analyze/round8-defect-class-truth.test.ts` :: `class asset glob containment rejects a character-class glob that matches outside the repo` |
| `BUG-1141` | `families: {"fam-a": null}` (or a non-string field) | `loadClassLedger` throws a TypeError and aborts the openspec gate | `tests/checks/analyze/round8-defect-class-truth.test.ts` :: `a null or non-string class ledger row becomes a ledger error instead of throwing` |
| `BUG-1142` | live card rewrites `opened` to an already-counted date | round 3 becomes round 2 or round 1 | `tests/checks/analyze/round8-defect-class-truth.test.ts` :: `backdating opened to an existing date cannot lower a live card round` |
| `BUG-1143` | `family: constructor` | `registered=true`, escape-rate count becomes NaN | `tests/checks/analyze/round8-defect-class-truth.test.ts` :: `a prototype-key family slug is not reported as a registered class` |
| `BUG-1144` | `- 编组: banana` | `classGateErrors` returns [] | `tests/checks/analyze/round8-defect-class-truth.test.ts` :: `classGateErrors rejects a 编组 value other than solo or cluster` |

## Context

- Deterministic tooling plane: `tools/backlog/defect-class.ts` (registry reader, round math, asset checks, class gate) and `probes/analyze/defect-families.json` (class rows + roundDates).
- `roundDates` are the GC-surviving date seal; `escape-stats` daily buckets hold the same class-keyed dates after cards are pruned.
- Checked rejected: none: `pnpm openspec:rejected --domain backlog` has no active route for this tooling guard.

## Goals / Non-Goals

- Restore class-round history from `escape-stats`, make asset containment path-real, and read malformed ledger rows as named errors.
- Make a live card's round independent of its self-authored `opened` date; enforce the declared grouping enum.
- Non-goal: rebuilding pruned archived cards or changing the registry's class taxonomy.

## Decisions

- Backfill `roundDates` from `escape-stats.recentDailyBuckets[*].byFamily`: 11 missing dates across 10 registered families (including `host-tool-guard-boundary@2026-12-20`, `cockpit-projection-truth@2026-12-05/20`).
- `roundOrdinal` for a live card = distinct dates of the whole class (sealed + archived + every live card's date), regardless of own `opened`; archived cards keep the date-ordered count.
- `assetFileProblem` adds a `realpathSync` containment check; glob tokens check every match's relative path and reuse `assetFileProblem`.
- `loadClassLedger` validates each family row: non-object rows and non-string `label|owner|asset|status` become ledger errors (row skipped); invalid `roundDates` remain ledger errors. Class lookups use `Object.hasOwn`.
- `classGateErrors` requires `编组` to be exactly `solo` or `cluster`.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `loadClassLedger` | missing file → empty ledger | null row / non-string field → named error | old wave-scoped `family` resolved via bugs map | registered class row | same | pure |
| `roundOrdinal` (live) | no summary → 1 | missing `opened` is not counted | archived date still counts | current round = all dates | same | pure |
| `classAssetProblems` | empty asset → problem | symlink/glob outside repo → problem | n/a | real repo files pass | same | pure |
| `classGateErrors` grouping | missing → error | `banana` → error | n/a | solo, cluster pass | same | pure |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `assetFileProblem` | realpath containment rejects outside targets | missing/unreadable → does not exist |
| `loadClassLedger` | n/a | malformed JSON → empty ledger; malformed row → error |

## Alternatives

- Promote to openspec/rejected/: no (local bug fixes conforming to the documented defect-class ledger contract)

## Risks / Trade-offs

- Restored rounds raise escalation requirements for classes that previously read round 1; the new class gate refuses a local patch at round 3+ by design.
- Live cards in one class now all report the class's current round (not ordered among themselves); this is the intended class-level meaning.

## Migration Plan

none
