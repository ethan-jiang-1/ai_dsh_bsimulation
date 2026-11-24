# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-259` | a brief string field carries `\n` | the rendered region breaks its own grammar | `tests/lib/gates/brief.e2e.mjs :: a multi-line brief scalar is either rejected or rendered as a readable document` |
| `BUG-270` | a repeated field line, a forged posture, or a forged question in CURRENT.md | the reader takes the first match / never compares, so the divergence is invisible | `tests/lib/run/state.e2e.mjs :: CURRENT.md fails when the Question or posture diverges and when a field repeats` |

## Context

`validateBrief` checks types and shapes, not line discipline; `renderBriefText` interpolates. `compassErrors` compares a fixed field list through `compassValue`, which returns the first match, and never checked the `## Question` section or `posture`.

## Goals / Non-Goals

- Goals: one-line scalars; CURRENT.md repeats no field and matches its question and posture.
- Non-Goals: the renderer's bytes, the compass writer, the reader semantics.

## Decisions

- `checkScalarLines` recurses the whole brief and fails the exact path (`call.confidence_reason`), so a new field is covered without a list to maintain.
- The compass checks compare against `postureSummary`/`readQuestionSafe` — the same functions the writer uses, so writer and verifier cannot drift.
- The required-path loop now distinguishes the two by-contract directories (`panel/verdicts`, `candidates/<id>/pev/c`) from files, which the directory-kind check surfaced.

## Alternatives

- Escaping newlines at render time: rejected — it silently rewrites author text and keeps an unreadable source.
- Comparing the raw compass field list only: rejected — it is what hid the divergence.

## Risks / Trade-offs

- A case whose CURRENT.md was hand-edited now fails structure until regenerated (`bsim status`), which is the intended repair.

## Migration Plan

- None: `bsim status`/`advance` regenerate CURRENT.md.
