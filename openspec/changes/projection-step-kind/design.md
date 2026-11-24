# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-279` | `basis/BASIS.md` is a directory | the step reads `ran` | `tests/lib/cockpit/cockpit-process.spec.mjs :: the process steps report unreadable, not ran, when an artifact is a directory` |

## Context

`processEvidence` used `caseFiles.exists` for files and `hasVerdict`/`hasIteration` for directories; `exists` is kind-agnostic.

## Goals / Non-Goals

- Goals: a third state `unreadable` derived from the artifact's kind.
- Non-Goals: the client rendering (it prints the state string), the entry predicates.

## Decisions

- `evidenceState(files, runDir, rel, want)` returns `missing` / `unreadable` / `ran`; `want` says whether the artifact is a file or a directory.
- `basis` needs both files: `unreadable` wins over `missing`, because a wrong-kind artifact is the more actionable fact.

## Alternatives

- Throwing: rejected — the panel must stay renderable.

## Risks / Trade-offs

- A new state string reaches the client; the client renders `step.state` verbatim, so no copy key is required.

## Migration Plan

- None.
