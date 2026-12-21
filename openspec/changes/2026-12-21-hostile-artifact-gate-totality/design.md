# Design

## Context

- Checked rejected: `openspec/rejected/repo.md` R-049 (one change, not per file), R-052 (public-seam proof), R-053 (no baseline relaxation), R-057 (no hardcoded gate/command arrays); no new rejected route.
- Contract: `openspec/specs/run/gates/spec.md` — "Case artifact reads stay contained and fail closed on wrong file kinds" (no absolute path, no throw to the caller).

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-857 | `state.json` missing | gate error carries the absolute run dir | `tests/lib/gates/hostile-artifact-matrix.spec.ts` :: state.json missing is rejected without leaking the run dir |
| BUG-858 | `assessment/ASSESSMENT.md` is a directory | `checkBrief` throws ArtifactReadError | `tests/lib/gates/hostile-artifact-matrix.spec.ts` :: checkBrief returns data when ASSESSMENT.md is a directory |

## Goals / Non-Goals

- Goal: hostile-artifact gate reads return contained data (no host path, no throw): the two card symptoms plus the live direct-call siblings found in the sweep.
- Non-Goal: no change to `runGate`, no vendor edit.

## Decisions

- BUG-857: fix at the source message in `readState` (both missing branches) instead of stripping paths in each gate catch — the message itself must not carry the host path.
- BUG-858: add an `isArtifactReadError` branch to `checkBrief`'s outer catch, mirroring the existing `GrammarError` branch; the `regionErrors` `files.read` call stays where it is and the outer catch covers it.
- Restore the `state.json missing` row in the shared hostile-artifact matrix and add two card-specific tests with distinct titles so each card keeps its own red→green.
- Sweep: probing all 16 gate functions directly on the matrix's hostile shapes found more ArtifactReadError throws — `checkAssessment` on a directory ASSESSMENT.md, `checkAssessment` / `checkFinal` / `checkSources` on an `assessment/DECISIONS.md` directory, and `checkAssessment` / `checkAuthorize` / `checkFinal` / `checkFrame` / `checkReview` on a `decisions/DECISIONS.md` directory. A shared `gates/gate-data.ts` `gateData` wraps five gate bodies (assessment, authorize, frame, review, sources); `checkFinal` gets the same `isArtifactReadError` branch as `checkBrief`. A `direct gate functions stay total on the hostile artifacts` test pins all 16 gate functions.
- Family: `hostile-artifact-gate-totality`, registered in `probes/analyze/defect-families.json` (label/owner/asset/status) per the per-wave closeout rule.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `readState` missing message | state.json absent → `state: state.json is missing` | other state corrupt shapes unchanged (`is not valid JSON`, `must be a JSON object`) | archived-replacement hint unchanged | n/a | n/a | same error each call |
| `checkBrief` catch | directory ASSESSMENT.md → `{ok:false, errors}` | GrammarError path unchanged | legacy brief gate unchanged | n/a | n/a | same data each call |
| `gateData` wrapper (assessment/authorize/frame/review/sources) + checkFinal catch | directory ASSESSMENT.md / assessment-DECISIONS.md / decisions-DECISIONS.md → `{ok:false, errors}` | GrammarError path unchanged | legacy gate unchanged | n/a | n/a | same data each call |

## Alternatives

- Catch in `regionErrors` only: narrower; other read paths in the gate could still throw.
- Wrap `runGate` only: does not fix direct `checkBrief` callers (the card's symptom).
- Promote to openspec/rejected/: no (bug fix within an existing requirement)

## Risks / Trade-offs

- The state error wording changes from `state.json missing in <runDir>` to `state.json is missing`; three tests pinned the old regex (`tests/cli/commands-errors.spec.ts`, `tests/lib/run/lock-internals.spec.ts`, `tests/cli/concurrency.e2e.ts`) and were loosened to `/state\.json (?:is )?missing/`.
- The sweep covers the matrix's hostile shapes plus the two decisions-directory shapes probed; it does not claim totality for every malformed input.
- `archivedReplacementHint` still names the archived path (pre-existing, not one of the matrix shapes) — explicitly out of scope for this fix.

## Migration Plan

- none
