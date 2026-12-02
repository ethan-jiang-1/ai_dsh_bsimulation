# Design: cockpit-projection-symlink-degradation

## Context

`caseFiles(runDir)` intentionally validates containment via `assertContainedPath` inside every method (`exists`, `kind`, `list`, `stat`, `read`), raising `GrammarError (G18)` whenever any symlink segment escapes the case root. Multiple cockpit readers called `files.exists()` or `files.kind()` before entering `try/catch`, turning a single escaping symlink into an unhandled 400 crash on `/bizsim/projection`.

## Goals / Non-Goals

- **Goals:**
  - Catch `isArtifactReadError` (covering `GrammarError G17/G18` and kernel fs errors) around every optional artifact probe across `projection.mjs`, `process.mjs`, `studio.mjs`, and `brief-readiness.mjs`.
  - Report each degraded path once in `errors[]` while keeping all unaffected projection segments intact and leaking 0 bytes of the outside symlink target.
  - Lock the invariant with a multi-artifact escaping-symlink canary matrix.
- **Non-Goals:**
  - Weakening `caseFiles` or `assertContainedPath` (gates and writers must still fail closed on G18).
  - Changing HTTP route handling (`routes.mjs`, addressed separately in C3b).

## Decisions

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-351` | Escaping `decisions/DECISIONS.md` symlink (with or without `assessment/DECISION.json`) | `countTableRows` / `briefStatus` throws G18 -> `/bizsim/projection` 400 | `tests/lib/cockpit/cockpit-process.spec.mjs :: escaping decisions/DECISIONS.md symlink degrades into errors without crashing buildProjection or leaking target content` |
| `BUG-382` | Escaping symlink on `frame/GOAL.md`, `basis/BASIS.md`, `scenarios/SCENARIOS.md`, `assessment/ASSESSMENT.md`, `panel/verdicts`, `pev/a`, `assessment/DECISIONS.md`, `human/FEEDBACK.md` | `buildProjection`, `buildProcessDetail`, `buildStudioDetail` throw G18 -> HTTP 400 | `tests/lib/cockpit/cockpit-process.spec.mjs :: escaped symlinks on non-ledger artifacts degrade partially across default, process, and studio projections without leaking target content` |

1. **`brief-readiness.mjs`**: Move `files.exists` inside `try/catch` in `judgmentState`, introduce `hasMatchingEntry` catching `isArtifactReadError` in `processState`, and guard `briefDigest` in `briefStatus` so escaping `decisions/DECISIONS.md` degrades `digest` to `null`.
2. **`projection.mjs`**: Move `files.exists` inside `try/catch` in `countTableRows` and `panelStats` (returning `{ seats: 0, invalid: 0, unreadable: true, distribution }` so `reliability.panel.state` and `processEvidence` report `'unreadable'`), guard `hasIteration`, `evidenceState`, `retryExhausted` (`safeRetryExhausted`), and `pendingBlockRequest` in `refusal`.
3. **`process.mjs`**: Move `files.exists` inside `try/catch` in `readVerdicts`, route all 5 `phaseArtifacts` existence probes through `artifactPresent`, and guard `retryExhausted` with `safeRetryExhausted`.
4. **`studio.mjs`**: Move `files.exists` inside `try/catch` in `readSectionTableSafe` and `readVerdicts`, deduplicating repeated probes (e.g. `frame/GOAL.md` read twice by `readCriteria`).

## Alternatives

- **Making `caseFiles().exists()` swallow `G18` globally:** Rejected because product gates (`structure`, `basis`, `panel`, `pev`, `brief`) rely on `caseFiles` failing closed with `GrammarError G18` when a symlink escapes the case root.

## Risks / Trade-offs

- Only `isArtifactReadError(error)` is caught; genuine programming bugs (`TypeError`, `ReferenceError`) still rethrow immediately.
