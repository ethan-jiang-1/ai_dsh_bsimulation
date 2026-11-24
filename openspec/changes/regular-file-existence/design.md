# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-258` | a required artifact path is replaced by a directory | the gate passes (never re-read) or crashes `EISDIR` on the two paths it re-reads | `tests/lib/gates/artifact-gates.spec.mjs :: structure fails when a required path is a directory instead of a regular file` |
| `BUG-269` | `decisions/DECISIONS.md` is a directory | `buildProjection`/`buildProcessDetail` throw a raw `EISDIR` | `tests/lib/cockpit/cockpit-process.spec.mjs :: the process and projection documents report a directory artifact as unreadable instead of throwing` |

## Context

`caseFiles.exists` is `fs.existsSync`, true for any entry type. `checkStructure` used it as "the artifact is there"; the cockpit rethrew non-`GrammarError` failures from its ledger readers. Both turn a wrong-type entry into either silence or a crash.

## Goals / Non-Goals

- Goals: one typed existence predicate; one artifact-error classifier; both readers name the path.
- Non-Goals: the FINAL predicate, route status codes, gate verdicts for healthy cases.

## Decisions

- `caseFiles.kind` answers `file|dir|other|missing` from `lstat` under the containment walk: a symlink escaping the case still fails G18 before the type question is asked.
- `checkStructure` returns early when any required path has the wrong type: the downstream checks read those same paths and would crash on the same defect; the wrong-type errors are complete on their own.
- `isArtifactReadError` accepts a `GrammarError` or an error carrying an fs `code`; a programming `TypeError` is still rethrown, so the classifier does not hide bugs.
- The cockpit wraps its *top-level* collection calls (`parseHitl`, `comparisonSet`, `latestDecision`, `pendingHitl`, `refusal`) rather than every nested read: one guard per collection point, deduplicated by message.

## Alternatives

- `files.exists` returning false for directories: rejected — it would silently change other callers that legitimately ask "is there an entry here".
- Catching every error at the builder root and returning a degraded payload: rejected — it loses the normal payload shape the client renders.

## Risks / Trade-offs

- A wrong-type artifact now fails the structure gate earlier than other checks, so a case with two independent defects reports the type one first; the errors are still complete for that defect class.

## Migration Plan

- None.
