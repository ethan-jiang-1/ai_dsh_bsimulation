# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-1075` | `removeRows` / `uninstall --legacy-rows` leaves comments only | Emits invalid empty/comments-only YAML | `tests/cli/round7-cli-truth.e2e.ts` :: `emits empty flow array when removeRows strips all entries leaving only comments` |
| `BUG-1076` | Multi-space dash indent + nested `documentsDirectory` | Drops keys or hijacks nested key | `tests/cli/round7-cli-truth.e2e.ts` :: `parses multi-space dash indent and ignores nested documentsDirectory keys` |
| `BUG-1077` | `---` prefix flow array or multiline flow row | Skips unsupported-shape refusal | `tests/cli/round7-cli-truth.e2e.ts` :: `flags unsupported shape for --- prefix flow arrays and multiline flow rows` |
| `BUG-1078` | Workspace contains `DSH_HOME` | Permitted by boundary checks | `tests/cli/round7-cli-truth.e2e.ts` :: `rejects workspace containing DSH_HOME in assertWorkspace and assertWorkspaceBoundary` |
| `BUG-1079` | `BSIM_HOME="   "` with valid `DSH_HOME` | Falls back to global `~/.dsh` | `tests/cli/round7-cli-truth.e2e.ts` :: `ignores whitespace-only BSIM_HOME when DSH_HOME is set` |
| `BUG-1080` | `setup.dshArgs` starts with `--flag` | Executed as binary in `doctor`/`start` | `tests/cli/round7-cli-truth.e2e.ts` :: `does not execute first dshArgs flag string as binary in doctor or start` |
| `BUG-1081` | `setup.json` profile key `.`, `..`, or `node_modules` | Crashes `doctor` | `tests/cli/round7-cli-truth.e2e.ts` :: `rejects invalid profile keys like ., .., and node_modules in readSetupRegistry` |
| `BUG-1082` | `migrate-case` targets `.hidden`/`.archive`/`not-case` | Creates hidden dirs, skips lock/markers | `tests/cli/round7-cli-truth.e2e.ts` :: `refuses hidden, .archive, and non-case targets in runs/ and writes markers on migrate-case` |
| `BUG-1083` | `allowFlagLike` followed by `--source=system` | Swallows inline flag as value | `tests/cli/round7-cli-truth.e2e.ts` :: `strips inline =value when checking knownFlag in parseCommand and isHelpRequest` |
| `BUG-1084` | `bsim brief --json` on missing `DECISION.json` | Exits `0` | `tests/cli/round7-cli-truth.e2e.ts` :: `exits non-zero for bsim brief --json when DECISION.json is missing` |
| `BUG-1085` | `bsim trace --events --json` fails | Empty stdout | `tests/cli/round7-cli-truth.e2e.ts` :: `emits JSON error payload on stdout for bsim trace --json failures` |
| `BUG-1086` | `research record` with `https://` or `"1"` | Stores invalid URL/timestamp | `tests/cli/round7-cli-truth.e2e.ts` :: `rejects bare https:// URL and invalid ISO-8601 timestamp in research record` |
| `BUG-1087` | String-form `dsh.bundle.patch` | Rejected by `bundlePatchProblems` | `tests/cli/round7-cli-truth.e2e.ts` :: `accepts valid string-form dsh.bundle.patch in bundlePatchProblems` |
| `BUG-1088` | Dangling symlink in `doctor --data --json` | Reports `exists: false` | `tests/cli/round7-cli-truth.e2e.ts` :: `reports dangling symlink as exists: true in doctor --data --json` |
| `BUG-1089` | Deleted `state.run_schema_version` with v12 `RUN_RECORD.md` | Versioned gates return `legacy: true` | `tests/lib/gates/round7-gates-and-unit.spec.ts` :: `fails closed when state.json drops run_schema_version while RUN_RECORD declares a version` |
| `BUG-1090` | Spoofed or `/` `logs/migration.json` | Bypasses `G17` containment in `publishRun` | `tests/lib/gates/round7-gates-and-unit.spec.ts` :: `rejects spoofed and filesystem-root logs/migration.json with G17 containment` |
| `BUG-1091` | `feedback --source system` / unconfirmed `DEC-*` | Clears pending block request | `tests/lib/gates/round7-gates-and-unit.spec.ts` :: `does not clear pending block request on spoofed system feedback row without confirmed DEC-id` |
| `BUG-1092` | Reordered `assessment/DECISIONS.md` table | Skips dangling `SRC-*` in `checkSources` | `tests/lib/gates/round7-gates-and-unit.spec.ts` :: `resolves D-ID column by header name in checkSources even on reordered tables` |
| `BUG-1093` | Prototype keys (`constructor`, `toString`, `valueOf`) | Bare bracket lookup crash/bypass | `tests/lib/gates/round7-gates-and-unit.spec.ts` :: `uses Object.hasOwn guards against prototype keys in phase-gates and decisions` |
| `BUG-1094` | Empty, negative, or duplicate `run_schema_version` row | Coerces to `0`/negative or shadows dup | `tests/lib/gates/round7-gates-and-unit.spec.ts` :: `rejects empty, negative, and duplicate run_schema_version rows in RUN_RECORD.md` |
| `BUG-1095` | Empty `iter-01/` alongside `iter-1/2/3` fails | Masks retry exhaustion | `tests/lib/gates/round7-gates-and-unit.spec.ts` :: `ignores empty iter-01 directory when counting numeric PEV retry slots` |
| `BUG-1096` | Switch `review_route` to `finalize` after validated H2 | Keeps candidate-bound H2 active | `tests/lib/gates/round7-gates-and-unit.spec.ts` :: `clears candidate-bound validated H2 disposition after review_route switches to finalize` |
| `BUG-1097` | Draft/stop `DEC-*` reviewer and `TBD` cells | Accepted by `checkAssessment` | `tests/lib/gates/round7-gates-and-unit.spec.ts` :: `rejects draft/stop reviewer DEC-id and TBD placeholder cells in checkAssessment` |
| `BUG-1098` | Backticked `` `SRC-1` `` readiness flip | Breaks `basisDigest` invariance | `tests/lib/gates/round7-gates-and-unit.spec.ts` :: `canonicalizes backticked source_id readiness when computing basisDigest` |
| `BUG-1099` | `exportCase` → `importCase` | Strips `+x` bit on `bin/bsim` | `tests/lib/gates/round7-gates-and-unit.spec.ts` :: `preserves executable mode on bin/bsim across exportCase and importCase` |
| `BUG-1100` | Non-array `provenance.decisions_recorded` | Normalized away before `validateBrief` | `tests/lib/gates/round7-gates-and-unit.spec.ts` :: `refuses non-array provenance.decisions_recorded in writeBrief before normalizing` |
| `BUG-1101` | Duplicate crux `id` / non-array `refs` | Accepted by `validateBrief` | `tests/lib/gates/round7-gates-and-unit.spec.ts` :: `rejects duplicate crux ids and non-array crux refs in validateBrief` |
| `BUG-1102` | Archived `frame_run` `revise`/`reject` row | Returned as confirmed by `archivedDecisionLines` | `tests/lib/gates/round7-gates-and-unit.spec.ts` :: `excludes confirmed frame_run revise/reject rows from archivedDecisionLines` |
| `BUG-1128` | Flow-rate cash / currency on `margin`/`lifetime_months` | Accepted by `formulaUnitError` | `tests/lib/gates/round7-gates-and-unit.spec.ts` :: `rejects flow-rate cash in runway and currency/scale/period on ltv margin and lifetime` |
| `BUG-1129` | `USDk`, `EUR/month/year`, `USD/USD`, `USD/abc` | Accepted or misparsed | `tests/lib/gates/round7-gates-and-unit.spec.ts` :: `rejects suffix-scaled currency tokens, invalid slash denominators, and conflicting periods` |

## Context

- Deterministic software plane (`packages/bizsim-pack/scripts/bsim/`, `src/lib/`, `src/shared/what-if.ts`).
- Checked rejected: `R-013`, `R-019`, `R-020`, `R-021`, `R-023`, `R-024`, `R-059` — all changes stay inside single-writer `bsim`, read-only `vendor/dsh`, isolated `DSH_HOME`, and fail-closed validation contracts.

## Goals / Non-Goals

- Fix all 30 verified Round 7 CLI/gates/unit defects with minimal surgical diffs and paired regression tests.
- Non-goal: altering `vendor/dsh/`, `src/cockpit/`, or `src/client/`.

## Decisions

- `profile-patch.ts`: emit valid `[]\n` when stripping all entries (preserving trailing comments cleanly); handle variable dash indentation; scope `documentsDirectory` to top-level or `config:`; reject `---`-prefixed flow arrays and multiline flow rows.
- `runs.ts`, `lifecycle.ts`, `adopt.ts`, `ingest.ts`: trim `BSIM_HOME` before falling back to `DSH_HOME`.
- `publish.ts`: reject filesystem-root `logs/migration.json#migrated_from` and cross-check `path.basename(raw)` against `state.migrated_from.run_id ?? state.run_id` (preserving legitimate `adopt` moves while rejecting spoofed foreign cases).
- `ledger.ts`: reject public `bsim feedback --source system`; require `disposition === 'accepted'` plus confirmed `block_disposition` `DEC-*` row in `pendingBlockRequest`.
- `what-if.ts`: keep `COMPACT_CURRENCY_SUFFIX = '(?![A-Za-z])'`, reject suffix-scaled currencies / invalid slash denominators / conflicting periods, check `burn.period` before `cash.period` in `calc.runway.v1`, and require dimensionless `margin` and currency-free `lifetime_months` in `calc.ltv.v1`.
- `research.ts`: parse with `new URL()` requiring `https:` + non-empty hostname and rejecting non-CRLF control chars (preserving `round2-writer-roundtrip.spec.ts` CRLF round-trip contract); validate `--retrieved-at` with strict ISO-8601 regex.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `readVersionedGateState` | returns `legacy: true` when both absent | error | fails closed if `RUN_RECORD` declares version | reads state | same | same |
| `migrationSource` | returns `null` | rejects root/non-string | checks `migrated_from.run_id ?? run_id` | same | same | same |
| `pendingBlockRequest` | returns `null` | ignores non-accepted/missing `DEC-*` | keeps pending | clears on confirmed `DEC-*` | same | same |
| `decisionRejection` | rejects unknown `type` | rejects prototype keys | unchanged | unchanged | same | pure |
| `recordSchemaVersionOf` | returns `null` | rejects empty/neg/dup | unchanged | returns int | same | pure |
| `formulaUnitError` | allows absent | rejects `USDk`/`USD/USD`/conflicting periods | rejects flow cash & currency margin/lifetime | accepts valid units | same | pure |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `doctor dataRow` | `lstatOf` reports `exists: true` + mode | `exists: false` only when absent |
| `assertWorkspaceBoundary` | existing check preserved | rejects home inside workspace |
| `publishRun` `migrationSource` | cross-checked basename | returns `null` (fails closed) |

## Alternatives

- Promote to openspec/rejected/: no (local bug fixes conforming to existing specs)

## Risks / Trade-offs

- Tighter `readVersionedGateState`, `migrationSource`, and `formulaUnitError` checks break 4 old tests that relied on buggy behavior; all 4 are updated to test the real intended invariants.

## Migration Plan

none
